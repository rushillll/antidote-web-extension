import UIKit
import WebKit

/// Owns the web view for one social network, so its page survives switching tabs.
@MainActor
final class SiteBrowser: NSObject, ObservableObject {
    let site: SocialSite
    let webView: WKWebView

    @Published private(set) var errorMessage: String?

    private var hasStarted = false

    init(site: SocialSite) {
        self.site = site

        let configuration = WKWebViewConfiguration()
        // The default data store is saved on this device, which keeps logins between launches.
        configuration.websiteDataStore = .default()
        configuration.allowsInlineMediaPlayback = true
        // Web views leave this out of their user agent. With it, sites serve their normal Safari version.
        configuration.applicationNameForUserAgent = "Version/18.0 Mobile/15E148 Safari/604.1"
        if let hidingScript = site.hidingScript {
            configuration.userContentController.addUserScript(hidingScript)
        }
        webView = WKWebView(frame: .zero, configuration: configuration)

        super.init()

        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true

        let refreshControl = UIRefreshControl()
        refreshControl.addTarget(self, action: #selector(pulledToRefresh), for: .valueChanged)
        webView.scrollView.refreshControl = refreshControl
    }

    func loadIfNeeded() {
        guard !hasStarted else { return }
        hasStarted = true
        reload()
    }

    func reload() {
        errorMessage = nil
        if webView.url == nil {
            webView.load(URLRequest(url: site.homeURL))
        } else {
            webView.reload()
        }
    }

    @objc private func pulledToRefresh() {
        reload()
    }

    private func finishedLoading(error: Error? = nil) {
        webView.scrollView.refreshControl?.endRefreshing()

        // Only network failures matter here. Cancelled loads are routine, for example
        // when a tap interrupts a page that is still loading.
        guard let error = error as? URLError, error.code != .cancelled else { return }
        errorMessage = error.localizedDescription
    }
}

extension SiteBrowser: WKNavigationDelegate {
    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void
    ) {
        // Links such as instagram:// would leave Antidote for the official app.
        let webSchemes = ["http", "https", "about", "blob", "data"]
        let scheme = navigationAction.request.url?.scheme?.lowercased() ?? ""
        decisionHandler(webSchemes.contains(scheme) ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        finishedLoading()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        finishedLoading(error: error)
    }

    func webView(
        _ webView: WKWebView,
        didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        finishedLoading(error: error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        // iOS can stop a background page to free memory, which would leave a blank screen.
        reload()
    }
}

extension SiteBrowser: WKUIDelegate {
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        // Links that ask for a new window open in place, because Antidote has no windows.
        webView.load(navigationAction.request)
        return nil
    }
}
