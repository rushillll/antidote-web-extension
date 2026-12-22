import WebKit

extension SocialSite {
    /// The style sheet in the app bundle that hides this site's short-form content.
    private var styleSheetName: String? {
        switch self {
        case .instagram: "instagram"
        case .facebook: nil
        }
    }

    /// Adds the site's style sheet to every page before anything is drawn, so hidden content never flashes up.
    var hidingScript: WKUserScript? {
        guard let styleSheetName else { return nil }
        guard let url = Bundle.main.url(forResource: styleSheetName, withExtension: "css"),
              let css = try? String(contentsOf: url, encoding: .utf8),
              let encoded = try? JSONEncoder().encode(css)
        else {
            // The file ships inside the app, so this can only be a mistake in the build.
            fatalError("Missing style sheet \(styleSheetName).css")
        }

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
}
