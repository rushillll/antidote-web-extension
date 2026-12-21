// Prints the text visible in an image, so a build log shows what the app displayed.
// Usage: swift read-text.swift <image>
import Foundation
import Vision

let request = VNRecognizeTextRequest()
let image = URL(fileURLWithPath: CommandLine.arguments[1])
try VNImageRequestHandler(url: image).perform([request])

for result in request.results ?? [] {
    print(result.topCandidates(1).first?.string ?? "")
}
