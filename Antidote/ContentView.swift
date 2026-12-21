import SwiftUI

struct ContentView: View {
    /// Remembered between launches, so Antidote reopens on the last site used.
    @AppStorage("selectedSite") private var selectedSite = SocialSite.instagram

    var body: some View {
        TabView(selection: $selectedSite) {
            ForEach(SocialSite.allCases) { site in
                SiteView(site: site)
                    .tabItem { Label(site.name, systemImage: site.symbolName) }
                    .tag(site)
            }
        }
    }
}
