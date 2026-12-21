import Foundation

/// A social network Antidote can open.
enum SocialSite: String, CaseIterable, Identifiable {
    case instagram
    case facebook

    var id: Self { self }

    var name: String {
        switch self {
        case .instagram: "Instagram"
        case .facebook: "Facebook"
        }
    }

    var symbolName: String {
        switch self {
        case .instagram: "camera"
        case .facebook: "person.2"
        }
    }

    var homeURL: URL {
        switch self {
        case .instagram: URL(string: "https://www.instagram.com/")!
        case .facebook: URL(string: "https://m.facebook.com/")!
        }
    }
}
