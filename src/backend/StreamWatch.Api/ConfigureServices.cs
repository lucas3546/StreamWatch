using System.Globalization;
using System.Reflection;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Hangfire;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpLogging;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.SignalR;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using StreamWatch.Api.Infraestructure.Middlewares;
using StreamWatch.Api.Infraestructure.Services;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Core.Options;
using StreamWatch.Core.Constants;
using StreamWatch.Infraestructure.Services;

namespace StreamWatch.Api;

public static class ConfigureServices
{
    internal const string RoomCreationLimit = "RoomCreation";
    internal const string MessageSendingLimit = "MessageSending";
    internal const string Administration = "Administration";
    internal const string AuthenticatedAccount = "AuthenticatedAccount";

    private static string? GetAuthenticatedUserId(HttpContext context)
    {
        if (context.User.Identity?.IsAuthenticated != true)
        {
            return null;
        }

        var userId = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
        return string.IsNullOrWhiteSpace(userId) ? null : userId;
    }

    public static IServiceCollection AddApiServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<S3StorageOptions>(configuration.GetSection("Storage"));

        services.AddTransient<BanCheckFactoryMiddleware>(); 
        
        services.AddHealthChecks();

        services.AddSignalR();
        services.AddSingleton<StreamWatch.Api.Hubs.RoomConnections>();
         
         services.AddHttpLogging(o =>
        {
            o.LoggingFields = HttpLoggingFields.RequestMethod
                            | HttpLoggingFields.RequestPath
                            | HttpLoggingFields.ResponseStatusCode
                            | HttpLoggingFields.Duration;
        });

         
         services.AddCors(options =>
         {
             options.AddDefaultPolicy(policy =>
             {
                 policy.WithOrigins("http://localhost:5173", "http://localhost:4173", "https://www.streamwatch.cc") // frontend
                     .AllowAnyHeader()
                     .AllowAnyMethod()
                     .AllowCredentials();
             });
         });
         
         services.AddAuthentication(options =>
             {
                 options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
                 options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
                 options.DefaultScheme = JwtBearerDefaults.AuthenticationScheme;
             })
             .AddJwtBearer(options =>
             {
                 string? jwtKey = configuration["JWT:Key"];
                 if(string.IsNullOrEmpty(jwtKey)) throw new ArgumentNullException("JWT KEY is null or empty");

                 options.SaveToken = true;
                 options.RequireHttpsMetadata = false;
                 options.TokenValidationParameters = new TokenValidationParameters()
                 { 
                    
                     ValidateIssuer = true,
                     ValidateAudience = true,
                     ValidAudience = configuration["JWT:Audience"],
                     ValidIssuer = configuration["JWT:Issuer"],
                     IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
                 };

                 options.Events = new JwtBearerEvents
                 {
                     OnTokenValidated = async context =>
                     {
                         if (context.Principal?.Identity is not ClaimsIdentity identity) return;
                         var accountId = identity.FindFirst(ClaimTypes.NameIdentifier)?.Value;
                         if (string.IsNullOrWhiteSpace(accountId)) return;

                         // Resolve role membership from Identity on each request so old JWTs cannot retain privileges.
                         var accounts = context.HttpContext.RequestServices.GetRequiredService<IIdentityService>();
                         var role = await accounts.GetAccountRoleAsync(accountId);
                         if (role is null)
                         {
                             context.Fail("Account not found.");
                             return;
                         }

                         foreach (var claim in identity.FindAll(identity.RoleClaimType).ToArray())
                             identity.RemoveClaim(claim);
                         identity.AddClaim(new Claim(identity.RoleClaimType, role));
                     },
                     OnMessageReceived = context =>
                     {
                         var accessToken = context.Request.Query["access_token"];

                         // If the request is for the hub
                         var path = context.HttpContext.Request.Path;
                         if (!string.IsNullOrEmpty(accessToken) &&
                             (path.StartsWithSegments("/hubs/streamwatch")))
                         {
                             // Read the token out of the query string
                             context.Token = accessToken;

                         }
                         return Task.CompletedTask;
                     }
                 };
             });

        services.AddAuthorization(options =>
        {
            options.AddPolicy(AuthenticatedAccount, policy => policy
                .RequireAuthenticatedUser()
                .RequireAssertion(context =>
                    !string.IsNullOrWhiteSpace(context.User.FindFirstValue(ClaimTypes.NameIdentifier))));
            options.AddPolicy(Administration, policy =>
                policy.RequireAuthenticatedUser()
                    .RequireClaim(ClaimTypes.NameIdentifier)
                    .RequireRole(Roles.Admin));
            options.AddPolicy("Moderation", policy =>
                policy.RequireRole(Roles.Admin, Roles.Mod)
            );
        });    
         
         services.AddRouting(options =>
         {
             options.LowercaseUrls = true;
             options.LowercaseQueryStrings = true;
         });
         services.AddHttpContextAccessor();
         services.AddControllers().AddJsonOptions(options =>
         {
             options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
         });;
         services.AddProblemDetails();
         services.AddOpenApi();
         services.AddScoped<ICurrentUserService, CurrentUserService>();
         services.AddSwaggerGen(c =>
         {
             c.EnableAnnotations();
             c.AddSecurityDefinition("StreamWatch", new OpenApiSecurityScheme() 
             {
                 Type = SecuritySchemeType.Http,
                 Scheme = "Bearer",
                 Name = "Authorization",
                 In = ParameterLocation.Header,
                 Description = "Enter the JWT:"
             });

             c.AddSecurityRequirement(document => new OpenApiSecurityRequirement
             {
                 [new OpenApiSecuritySchemeReference("StreamWatch", document)] = []
             });
         });
         
        services.AddSingleton<IUserIdProvider, NameUserIdProvider>();

        services.AddSingleton<IRealtimeMessengerService, RealtimeMessengerService>();


        services.AddRateLimiter(options =>
        {
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
            {
                var policy = context.GetEndpoint()?.Metadata.GetMetadata<EnableRateLimitingAttribute>()?.PolicyName;
                if ((policy is RoomCreationLimit or MessageSendingLimit) && GetAuthenticatedUserId(context) is not null)
                {
                    // These endpoints use independent account quotas, including for users behind a shared IP.
                    return RateLimitPartition.GetNoLimiter("AccountLimitedEndpoint");
                }

                return RateLimitPartition.GetSlidingWindowLimiter(
                    partitionKey: context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    factory: _ => new SlidingWindowRateLimiterOptions
                    {
                        PermitLimit = 200,
                        Window = TimeSpan.FromMinutes(1),
                        SegmentsPerWindow = 2,
                        QueueLimit = 0
                    });
            });

            options.AddPolicy(RoomCreationLimit, context =>
            {
                var userId = GetAuthenticatedUserId(context);
                return userId is null
                    ? RateLimitPartition.GetNoLimiter("")
                    : RateLimitPartition.GetFixedWindowLimiter(userId, _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 3,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0
                    });
            });

            options.AddPolicy(MessageSendingLimit, context =>
            {
                var userId = GetAuthenticatedUserId(context);
                return userId is null
                    ? RateLimitPartition.GetNoLimiter("")
                    : RateLimitPartition.GetTokenBucketLimiter(userId, _ => new TokenBucketRateLimiterOptions
                    {
                        TokenLimit = 5,
                        TokensPerPeriod = 1,
                        ReplenishmentPeriod = TimeSpan.FromSeconds(2),
                        QueueLimit = 0
                    });
            });

            options.AddPolicy("OnceEvery30Seconds", context =>
                RateLimitPartition.GetFixedWindowLimiter(
                    partitionKey: context.Connection.RemoteIpAddress?.ToString() ?? "default",
                    factory: _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 1,             
                        Window = TimeSpan.FromSeconds(30), 
                        QueueLimit = 0,
                        QueueProcessingOrder = QueueProcessingOrder.OldestFirst
                    }));
            
            options.AddPolicy("OnceEvery10Seconds", context =>
                RateLimitPartition.GetFixedWindowLimiter(
                    partitionKey: context.Connection.RemoteIpAddress?.ToString() ?? "default",
                    factory: _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 1,             
                        Window = TimeSpan.FromSeconds(10), 
                        QueueLimit = 0,
                        QueueProcessingOrder = QueueProcessingOrder.OldestFirst
                    }));

            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = async (context, cancellationToken) =>
            {
                var problem = new ProblemDetails
                {
                    Type = "https://tools.ietf.org/html/rfc6585#section-4",
                    Title = "Too Many Requests",
                    Status = StatusCodes.Status429TooManyRequests,
                    Detail = "You have exceeded the allowed request limit."
                };

                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
                {
                    var retryAfterSeconds = (int)Math.Ceiling(retryAfter.TotalSeconds);
                    context.HttpContext.Response.Headers.RetryAfter =
                        retryAfterSeconds.ToString(CultureInfo.InvariantCulture);
                    problem.Extensions["retryAfterSeconds"] = retryAfterSeconds;
                    var unit = retryAfterSeconds == 1 ? "second" : "seconds";
                    problem.Detail = $"Try again in {retryAfterSeconds} {unit}.";
                }

                await context.HttpContext.Response.WriteAsJsonAsync(problem, options: null, contentType: "application/problem+json", cancellationToken: cancellationToken);
            };

        });
 
        return services;
     }
}
