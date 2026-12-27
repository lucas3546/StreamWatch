using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Web;

namespace StreamWatch.Application.Common.Helpers;

public static class VideoUrlHelper
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(4) };

    public record YouTubeVideo(string Url, string Title, string ThumbnailUrl);

    public static string? GetVideoId(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        url = url.Trim();
        if (!url.Contains("://")) url = "https://" + url;
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) ||
            uri.Scheme is not ("http" or "https")) return null;

        var path = uri.AbsolutePath.Trim('/').Split('/');
        var id = uri.Host switch
        {
            "youtu.be" or "www.youtu.be" when path.Length == 1 => path[0],
            "youtube.com" or "www.youtube.com" or "m.youtube.com" or "music.youtube.com" => path switch
            {
                ["watch"] => HttpUtility.ParseQueryString(uri.Query)["v"],
                ["shorts" or "embed" or "live", var videoId] => videoId,
                _ => null
            },
            "www.youtube-nocookie.com" or "youtube-nocookie.com" when path is ["embed", _] => path[1],
            _ => null
        };

        return id != null && Regex.IsMatch(id, @"\A[A-Za-z0-9_-]{11}\z") ? id : null;
    }

    public static async Task<YouTubeVideo?> GetYouTubeVideoAsync(string? url)
    {
        var id = GetVideoId(url);
        if (id == null) return null;

        var watchUrl = $"https://www.youtube.com/watch?v={id}";
        var title = await GetTitleAsync(watchUrl);
        return new YouTubeVideo(watchUrl, title ?? $"YouTube · {id}",
            $"https://img.youtube.com/vi/{id}/hqdefault.jpg");
    }

    private static async Task<string?> GetTitleAsync(string watchUrl)
    {
        try
        {
            var endpoint = $"https://www.youtube.com/oembed?format=json&url={Uri.EscapeDataString(watchUrl)}";
            var data = await Http.GetFromJsonAsync<JsonElement>(endpoint);
            if (data.ValueKind == JsonValueKind.Object && data.TryGetProperty("title", out var title)
                && title.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(title.GetString()))
                return title.GetString()!.Trim();
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            // Some videos do not expose oEmbed metadata. Try the canonical watch page.
        }

        try
        {
            var html = await Http.GetStringAsync(watchUrl);
            var match = Regex.Match(html, @"<title>([^<]+) - YouTube</title>", RegexOptions.IgnoreCase);
            if (match.Success)
            {
                var title = WebUtility.HtmlDecode(match.Groups[1].Value).Trim();
                if (title.Length > 0) return title;
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            // A temporary metadata failure should not prevent adding the video.
        }
        return null;
    }
}
