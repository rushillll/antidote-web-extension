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

    func testReelsAreRemovedFromTheFeedThatComesWithThePage() async throws {
        let webView = try await load("""
        <script type="application/json" id="data">\(Self.feed)</script>
        <script>
        const feed = JSON.parse(document.getElementById("data").textContent).data.xdt_api__v1__feed__timeline__connection;
        document.body.insertAdjacentHTML("beforeend", feed.edges.map(edge => `<p>${edge.node.id}</p>`).join(""));
        </script>
        """)

        let posts = try await webView.evaluateJavaScript("[...document.querySelectorAll('p')].map(p => p.textContent)")
        XCTAssertEqual(posts as? [String], ["photo", "carousel", "suggested photo"])
    }

    func testReelsAreRemovedFromTheFeedLoadedWhileScrolling() async throws {
        let webView = try await load("<p></p>")
        let posts = try await webView.callAsyncJavaScript("""
        const { data } = await new Response(feed).json();
        const { edges, page_info } = data.xdt_api__v1__feed__timeline__connection;
        return [...edges.map(edge => edge.node.id), page_info.end_cursor];
        """, arguments: ["feed": Self.feed], contentWorld: .page)

        XCTAssertEqual(posts as? [String], ["photo", "carousel", "suggested photo", "next"])
    }

    func testReelsOutsideTheFeedDataAreLeftAlone() async throws {
        let webView = try await load("<p></p>")
        let count = try await webView.evaluateJavaScript("""
        JSON.parse('{"feed_":1,"messages":[{"media":{"product_type":"clips"}}]}').messages.length
        """)
        XCTAssertEqual(count as? Int, 1)
    }

    func testReelThatReachesTheFeedIsBlankButKeepsItsHeight() async throws {
        let webView = try await load("""
        <article id="photo" style="height: 300px"><a href="/p/abc/">1h</a></article>
        <article id="reel" style="height: 300px"><a href="/reel/abc/">1h</a></article>
        """)

        let result = try await webView.evaluateJavaScript("""
        ["photo", "reel"].map(id => {
            const post = document.getElementById(id);
            return `${getComputedStyle(post).visibility} ${post.offsetHeight}`;
        })
        """)
        XCTAssertEqual(result as? [String], ["visible 300", "hidden 300"])
    }

    // MARK: - Helpers

    /// A feed response in the shape Instagram sends, reduced to what matters here.
    private static let feed = """
    {"data": {"xdt_api__v1__feed__timeline__connection": {
      "edges": [
        {"node": {"id": "photo", "media": {"product_type": "feed"}, "explore_story": null}},
        {"node": {"id": "reel", "media": {"product_type": "clips"}}},
        {"node": {"id": "carousel", "media": {"product_type": "carousel_container", "carousel_media": [{"product_type": "carousel_item"}]}}},
        {"node": {"id": "suggested reel", "media": null, "explore_story": {"media": {"product_type": "clips"}}}},
        {"node": {"id": "suggested photo", "media": null, "explore_story": {"media": {"product_type": "feed"}}}},
        {"node": {"id": "row of reels", "media": null, "clips_netego": {"items": []}}}
      ],
      "page_info": {"end_cursor": "next", "has_next_page": true}
    }}}
    """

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
