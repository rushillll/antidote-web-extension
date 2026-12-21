import SwiftUI
import WebKit

/// Shows a web view that is owned by a `SiteBrowser`.
struct WebView: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView { webView }

    func updateUIView(_ webView: WKWebView, context: Context) {}
}
