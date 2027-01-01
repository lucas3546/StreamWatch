using Amazon;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Options;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Core.Enums;
using StreamWatch.Core.Options;

namespace StreamWatch.Infraestructure.Services;

public class S3StorageService : IStorageService
{
    private readonly string _bucketName;
    private readonly string _publicUrl;
    private readonly IAmazonS3 _s3;

    public S3StorageService(IOptions<S3StorageOptions> options, IAmazonS3 s3)
    {
        _bucketName = options.Value.PublicBucket;
        _publicUrl = options.Value.PublicBaseUrl;
        _s3 = s3;
    }
    
    public async Task<UploadedFile> UploadAsync(Stream fileStream, string fileName, string contentType)
    {
        var start = fileStream.CanSeek ? fileStream.Position : (long?)null;
        PutObjectRequest CreateRequest() => new()
        {
            BucketName = _bucketName,
            Key = fileName,
            InputStream = fileStream,
            AutoCloseStream = false,
            ContentType = contentType,
            DisablePayloadSigning = true,
        };
        
        try
        {
            await _s3.PutObjectAsync(CreateRequest());
        }
        catch (HttpRequestException ex) when (start.HasValue &&
            ex.HttpRequestError == HttpRequestError.SecureConnectionError)
        {
            // Retry a failed TLS handshake once, replaying the same object from its original offset.
            await Task.Delay(TimeSpan.FromMilliseconds(500));
            fileStream.Position = start.Value;
            await _s3.PutObjectAsync(CreateRequest());
        }

        return new UploadedFile(fileName, GetPublicUrl(fileName), _bucketName, contentType, null, null);
    }

    public Task DeleteAsync(string fileName)
    {
        return _s3.DeleteObjectAsync(_bucketName, fileName);
    }

    public async Task<string> GetPresignedUrl(string fileName, string contentType,DateTime expiresAt)
    {
        var presign = new GetPreSignedUrlRequest
        {
            BucketName = _bucketName,
            Key = fileName,
            Verb = HttpVerb.PUT,
            Expires = expiresAt,
            ContentType = contentType,
        };
        var presignedUrl = await _s3.GetPreSignedURLAsync(presign);
        
        return presignedUrl;
    }
    
    public async Task<UploadedFile?> GetFileMetadataAsync(string fileName)
    {
        var request = new GetObjectMetadataRequest()
        {
            BucketName = _bucketName,
            Key = fileName,
        };
        
        var response = await _s3.GetObjectMetadataAsync(request);
        
        return new UploadedFile(fileName, GetPublicUrl(fileName),_bucketName, response.Headers.ContentType, response.Headers.ContentLength, null);
    }

    public async Task<UploadedFile?> GetPartialVideoAsync(string fileName, long startByte, long endByte)
    {
        var request = new GetObjectRequest()
        {
            BucketName = _bucketName,
            Key = fileName,
            ByteRange = new ByteRange(startByte, endByte)
        };
        
        var response = await _s3.GetObjectAsync(request);
        
        var memory = new MemoryStream();
        await response.ResponseStream.CopyToAsync(memory);
        memory.Position = 0;
        
        return new UploadedFile(response.Key, GetPublicUrl(fileName),_bucketName, response.Headers.ContentType, response.Headers.ContentLength, memory);
    }
    

    public string GetPublicUrl(string filePath)
    {
        return string.IsNullOrEmpty(filePath) ? string.Empty : $"{_publicUrl}/{filePath}";
    }
}