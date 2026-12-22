import WebKit
import XCTest
@testable import Antidote

/// Loads sample Instagram markup in the app's real web view and checks what is left on screen.
@MainActor
final class InstagramHidingTests: XCTestCase {
    func testReelsTabIsHiddenAndLeavesNoGap() async throws {
        let webView = try await load("""
        <div id="bar" style="display: flex; justify-content: space-between; width: 400px">
          <div class="tab"><div><a id="home" href="/">Home</a></div></div>
          <div class="tab" id="reels-box"><div><a id="reels" href="/reels/">Reels</a></div></div>
          <div class="tab"><div><a id="messages" href="/direct/inbox/">Messages</a></div></div>
          <div class="tab"><div><a id="profile" href="/someone/">Profile</a></div></div>
        </div>
        """)

        let visible = try await visibleIDs(in: webView, among: ["bar", "home", "reels-box", "reels", "messages", "profile"])
        XCTAssertEqual(visible, ["bar", "home", "messages", "profile"])
    }

    func testReelsTabIsHiddenWhenItSharesABoxWithOtherTabs() async throws {
        let webView = try await load("""
        <div id="bar"><a id="home" href="/">Home</a><a id="reels" href="/reels/">Reels</a></div>
        """)

        let visible = try await visibleIDs(in: webView, among: ["bar", "home", "reels"])
        XCTAssertEqual(visible, ["bar", "home"])
    }

    func testReelsTabAddedLaterIsHidden() async throws {
        let webView = try await load("<div id='bar'><a id='home' href='/'>Home</a></div>")
        _ = try await webView.evaluateJavaScript("""
        document.getElementById("bar").insertAdjacentHTML("beforeend", "<a id='reels' href='/reels/'>Reels</a>"); null
        """)

        let visible = try await visibleIDs(in: webView, among: ["home", "reels"])
        XCTAssertEqual(visible, ["home"])
    }

    // MARK: - Helpers

    private func load(_ body: String) async throws -> WKWebView {
        let webView = SiteBrowser(site: .instagram).webView
        // Only the page's own content matters here, not how the app reacts to navigation.
        webView.navigationDelegate = nil
        webView.frame = CGRect(x: 0, y: 0, width: 400, height: 800)
        webView.loadHTMLString("<!DOCTYPE html><html><body>\(body)</body></html>", baseURL: SocialSite.instagram.homeURL)

        for _ in 0..<100 {
            let ready = try? await webView.evaluateJavaScript("document.readyState === 'complete' && document.body.children.length > 0")
            if ready as? Bool == true { return webView }
            try await Task.sleep(for: .milliseconds(100))
        }
        throw LoadError.pageDidNotLoad
    }

    private func visibleIDs(in webView: WKWebView, among ids: [String]) async throws -> [String] {
        let list = ids.map { "'\($0)'" }.joined(separator: ",")
        let result = try await webView.evaluateJavaScript(
            "[\(list)].filter(id => document.getElementById(id).getClientRects().length > 0)"
        )
        return try XCTUnwrap(result as? [String])
    }

    private enum LoadError: Error {
        case pageDidNotLoad
    }
}
