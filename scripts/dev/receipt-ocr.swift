import Foundation
import Vision
import ImageIO

// Fixed helper: read stdin only, output text only, no networking.
do {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    guard data.count > 0 && data.count <= 5 * 1024 * 1024,
          let source = CGImageSourceCreateWithData(data as CFData, nil),
          CGImageSourceGetCount(source) == 1,
          let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
          let width = props[kCGImagePropertyPixelWidth] as? Int,
          let height = props[kCGImagePropertyPixelHeight] as? Int,
          width > 0, height > 0, width <= 8000, height <= 8000,
          width * height <= 24000000 else { exit(2) }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    let supported = try request.supportedRecognitionLanguages()
    let preferred = ["da-DK", "en-US"].filter { supported.contains($0) }
    if !preferred.isEmpty { request.recognitionLanguages = preferred }
    request.automaticallyDetectsLanguage = true
    request.usesLanguageCorrection = false
    try VNImageRequestHandler(data: data, options: [:]).perform([request])
    let rows = (request.results ?? []).sorted {
        $0.boundingBox.midY > $1.boundingBox.midY
    }.compactMap { $0.topCandidates(1).first?.string }
    let result = rows.joined(separator: "\n")
    guard result.utf8.count <= 64000 else { exit(3) }
    print(result)
} catch { exit(1) }
