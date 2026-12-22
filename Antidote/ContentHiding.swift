import WebKit

extension SocialSite {
    /// The scripts that keep this site's short-form content off the screen.
    /// They run before the page does, so hidden content never flashes up.
    var hidingScripts: [WKUserScript] {
        switch self {
        case .instagram:
            [
                styleScript(css: bundledText("instagram", "css")),
                // Shares the page's JavaScript world, because it changes the data the page reads.
                WKUserScript(
                    source: bundledText("instagram", "js"),
                    injectionTime: .atDocumentStart,
                    forMainFrameOnly: true,
                    in: .page
                ),
            ]
        case .facebook:
            []
        }
    }

    /// Adds a style sheet to the page.
    private func styleScript(css: String) -> WKUserScript {
        let encoded = try! JSONEncoder().encode(css)
        let source = """
        const style = document.createElement("style");
        style.textContent = \(String(decoding: encoded, as: UTF8.self));
        document.documentElement.append(style);
        """
        return WKUserScript(
            source: source,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true,
            in: .defaultClient
        )
    }

    private func bundledText(_ name: String, _ fileExtension: String) -> String {
        guard let url = Bundle.main.url(forResource: name, withExtension: fileExtension),
              let text = try? String(contentsOf: url, encoding: .utf8)
        else {
            // The file ships inside the app, so this can only be a mistake in the build.
            fatalError("Missing \(name).\(fileExtension)")
        }
        return text
    }
}
