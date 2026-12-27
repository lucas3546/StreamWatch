namespace StreamWatch.Core.Options;

public class S3StorageOptions
{
    public string AccessKey { get; set; } = "";
    public string SecretKey { get; set; } = "";
    public string ServiceURL { get; set; } = "";
    public string PublicBucket { get; set; } = "";
    public string PublicBaseUrl { get; set; } = "";
    public long LimitUsagePerUser {get; set;} = 0; //
    public int MaxSubtitleBytes { get; set; } = 5 * 1024 * 1024;
}
