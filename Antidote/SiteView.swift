import SwiftUI

/// One social network, with a retry screen for when it can't be reached.
struct SiteView: View {
    @StateObject private var browser: SiteBrowser

    init(site: SocialSite) {
        _browser = StateObject(wrappedValue: SiteBrowser(site: site))
    }

    var body: some View {
        WebView(webView: browser.webView)
            .overlay {
                if let message = browser.errorMessage {
                    ContentUnavailableView {
                        Label("Can't open \(browser.site.name)", systemImage: "wifi.slash")
                    } description: {
                        Text(message)
                    } actions: {
                        Button("Try again") { browser.reload() }
                            .buttonStyle(.borderedProminent)
                    }
                    .background(Color(.systemBackground))
                }
            }
            .onAppear { browser.loadIfNeeded() }
    }
}
