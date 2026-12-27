using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using StreamWatch.Core.Enums;

namespace StreamWatch.Application.Common.Helpers;

public static class SubtitleValidationHelper
{
    private static readonly UTF8Encoding Utf8 = new(false, true);
    private static readonly Regex VttTiming = new(
        @"^((?:\d{2,}:)?\d\d:\d\d\.\d{3})[ \t]+-->[ \t]+((?:\d{2,}:)?\d\d:\d\d\.\d{3})(?:[ \t]|$)",
        RegexOptions.NonBacktracking);
    private static readonly Regex OverrideSize = new(
        @"\\(?:bord|shad|blur|be|fs|fscx|fscy|xbord|ybord|xshad|yshad)([-+]?\d+(?:\.\d+)?)",
        RegexOptions.NonBacktracking | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Encoding Utf16LittleEndian = new UnicodeEncoding(false, false, true);
    private static readonly Encoding Utf16BigEndian = new UnicodeEncoding(true, false, true);
    private static readonly Encoding Windows1252 = CodePagesEncodingProvider.Instance.GetEncoding(1252)!;

    public static string? Validate(byte[] bytes, SubtitleFormat format) =>
        Validate(bytes, format, out _);

    public static string? Validate(byte[] bytes, SubtitleFormat format, out byte[] normalized)
    {
        normalized = bytes;
        string text;
        try
        {
            var encoding = DetectEncoding(bytes);
            text = encoding.GetString(bytes).TrimStart('\uFEFF');
            if (encoding != Utf8) normalized = Utf8.GetBytes(text);
        }
        catch (DecoderFallbackException)
        {
            return "The subtitle contains invalid text for its encoding.";
        }

        return ValidateText(text, format);
    }

    private static Encoding DetectEncoding(ReadOnlySpan<byte> bytes)
    {
        if (bytes.StartsWith(new byte[] { 0xFF, 0xFE })) return Utf16LittleEndian;
        if (bytes.StartsWith(new byte[] { 0xFE, 0xFF })) return Utf16BigEndian;
        if (bytes.StartsWith(new byte[] { 0xEF, 0xBB, 0xBF })) return Utf8;

        // Subtitle headers and timestamps contain ASCII, which exposes the byte order in UTF-16.
        int littleEndianPairs = 0, bigEndianPairs = 0;
        for (int index = 0; index + 1 < bytes.Length; index += 2)
        {
            if (bytes[index] is >= 0x09 and <= 0x7E && bytes[index + 1] == 0) littleEndianPairs++;
            if (bytes[index] == 0 && bytes[index + 1] is >= 0x09 and <= 0x7E) bigEndianPairs++;
        }
        if (littleEndianPairs >= 4 && littleEndianPairs > 4 * bigEndianPairs) return Utf16LittleEndian;
        if (bigEndianPairs >= 4 && bigEndianPairs > 4 * littleEndianPairs) return Utf16BigEndian;

        try
        {
            Utf8.GetCharCount(bytes);
            return Utf8;
        }
        catch (DecoderFallbackException)
        {
            // These encodings agree outside the C1 range. In that range prefer Windows punctuation.
            foreach (var value in bytes)
                if (value is >= 0x80 and <= 0x9F) return Windows1252;
            return Encoding.Latin1;
        }
    }

    private static string? ValidateText(string text, SubtitleFormat format)
    {
        if (text.Any(ch => char.IsControl(ch) && ch is not ('\n' or '\r' or '\t')))
            return "Subtitle files must contain plain text.";

        using var reader = new StringReader(text);
        if (format == SubtitleFormat.Srt) return ValidateSrt(reader);

        bool vtt = format == SubtitleFormat.Vtt;
        var header = reader.ReadLine()?.Trim();
        if (vtt && header != "WEBVTT" && header?.StartsWith("WEBVTT ") != true && header?.StartsWith("WEBVTT\t") != true)
            return "Missing WEBVTT header.";

        var section = "";
        var script = false;
        string[] styleFields = [];
        int cues = 0, styles = 0, lines = 0;
        int start = -1, end = -1, content = -1;
        bool hasText = false, awaitingText = false, separated = false;
        for (var raw = header; raw != null; raw = reader.ReadLine())
        {
            var line = raw.Trim();
            if (++lines > 150000 || line.Length > 16384 || cues > 50000 || styles > 512)
                return "Subtitle file is too complex.";

            if (vtt)
            {
                if (line.Length == 0) { separated = true; awaitingText = false; }
                else if (line.Contains("-->"))
                {
                    var timing = VttTiming.Match(line);
                    if (!separated || !timing.Success || !ValidRange(timing.Groups[1].Value, timing.Groups[2].Value, true))
                        return "Invalid WebVTT cue timing.";
                    cues++;
                    awaitingText = true;
                }
                else if (awaitingText) hasText = true;
                continue;
            }

            if (line.StartsWith('[') && line.EndsWith(']'))
            {
                section = line.ToLowerInvariant();
                if (section is "[fonts]" or "[graphics]") return "Embedded attachments are unsupported.";
                if (section == "[script info]") script = true;
                styleFields = [];
                start = end = content = -1;
            }
            else if (section.EndsWith("styles]") && line.StartsWith("Format:"))
            {
                styleFields = line[7..].Split(',', StringSplitOptions.TrimEntries);
            }
            else if (line.StartsWith("Style:", StringComparison.OrdinalIgnoreCase))
            {
                styles++;
                var values = line[6..].Split(',', StringSplitOptions.TrimEntries);
                if (!ValidStyle(styleFields, values)) return "Invalid or unsupported subtitle style.";
            }
            else if (section == "[events]" && line.StartsWith("Format:"))
            {
                var fields = line[7..].Split(',', StringSplitOptions.TrimEntries);
                start = Array.IndexOf(fields, "Start");
                end = Array.IndexOf(fields, "End");
                content = Array.IndexOf(fields, "Text");
                if (fields.Length > 32 || content != fields.Length - 1) return "Invalid dialogue format.";
            }
            else if (line.StartsWith("Dialogue:", StringComparison.OrdinalIgnoreCase))
            {
                if (section != "[events]" || start < 0 || end < 0 || content < 0) return "Missing Events format.";
                var fields = line[9..].Split(',', content + 1, StringSplitOptions.TrimEntries);
                if (fields.Length <= content || !ValidRange(fields[start], fields[end], false))
                    return "Invalid dialogue timing.";
                cues++;
                hasText |= fields[content].Length > 0;
                foreach (var block in fields[content].Split('{').Skip(1))
                {
                    foreach (Match match in OverrideSize.Matches(block.Split('}', 2)[0]))
                        if (!InRange(match.Groups[1].Value, 2048)) return "Subtitle override exceeds supported limits.";
                }
            }
        }
        return (vtt || script) && hasText && cues is > 0 and <= 50000 && styles <= 512
            ? null : "No valid subtitle cues found.";
    }

    private static string? ValidateSrt(StringReader reader)
    {
        const string timestamp = @"hh\:mm\:ss\,fff";
        int lines = 0, cues = 0;
        string? ReadLine() => ++lines > 150000 ? null : reader.ReadLine();

        while (ReadLine() is { } line)
        {
            if (line.Length == 0) continue;
            // Vidstack accepts both numbered and unnumbered SubRip cues.
            if (int.TryParse(line.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out _))
                line = ReadLine() ?? "";

            var times = line.Split("-->", 2, StringSplitOptions.TrimEntries);
            if (times.Length != 2 ||
                !TimeSpan.TryParseExact(times[0], timestamp, CultureInfo.InvariantCulture, out var start) ||
                !TimeSpan.TryParseExact(times[1], timestamp, CultureInfo.InvariantCulture, out var end) ||
                end <= start)
                return "Expected SRT timing like 00:00:01,000 --> 00:00:03,000.";

            bool hasText = false;
            while (ReadLine() is { Length: > 0 } dialogue)
            {
                if (dialogue.Length > 16384) return "Subtitle line is too long.";
                if (dialogue.Contains("-->")) return "Separate SRT cues with a blank line.";
                hasText |= !string.IsNullOrWhiteSpace(dialogue);
            }

            if (!hasText) return "Each SRT cue must contain text.";
            if (++cues > 50000) return "Subtitle file is too complex.";
        }
        if (lines > 150000) return "Subtitle file is too complex.";
        return cues == 0 ? "No valid SRT cues found." : null;
    }

    private static bool ValidStyle(string[] fields, string[] values)
    {
        if (fields.Length != values.Length || fields.Length > 40) return false;
        for (var index = 0; index < fields.Length; index++)
        {
            var value = values[index];
            if (value.Length > 128 || value.IndexOfAny([';', '{', '}']) >= 0) return false;
            var field = fields[index];
            if (field is "Name" or "Fontname") continue;
            if (field.EndsWith("Colour", StringComparison.OrdinalIgnoreCase))
            {
                if (!Regex.IsMatch(value, @"^(?:&H[0-9a-fA-F]{1,8}&?|-?\d{1,10})$")) return false;
                continue;
            }

            // Vidstack expands Outline into CSS shadows around the glyph.
            int limit = field is "Outline" or "Shadow" ? 32 : 16384;
            if (!InRange(value, limit)) return false;
        }
        return true;
    }

    private static bool InRange(string value, int maximum) =>
        decimal.TryParse(value, NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint,
            CultureInfo.InvariantCulture, out var number) && number >= -maximum && number <= maximum;

    private static bool ValidRange(string start, string end, bool vtt)
    {
        string[] formats = vtt ? [@"mm\:ss\.fff", @"hh\:mm\:ss\.fff"] : [@"h\:mm\:ss\.ff", @"hh\:mm\:ss\.ff"];
        return TimeSpan.TryParseExact(start, formats, CultureInfo.InvariantCulture, out var from)
            && TimeSpan.TryParseExact(end, formats, CultureInfo.InvariantCulture, out var to) && to > from;
    }
}
