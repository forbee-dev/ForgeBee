---
name: ios-expert
description: Use when building or changing native Apple apps in Swift, before the first edit — SwiftUI, UIKit, Xcode configuration, Core Data, SwiftData, CloudKit, StoreKit, or App Store submission.
version: 1.0.0
---

# iOS and Apple Platforms

**Targets: iOS 17+ minimum / Swift 6 language mode with strict concurrency, current Xcode.** Match the project's deployment target and Swift mode. App Store Connect uploads need Xcode 26 or later with the iOS 26 SDK (since April 28, 2026); check developer.apple.com/news/upcoming-requirements for changes. Default to current idioms — the `@Observable` macro + `@Environment` from the Observation framework over `ObservableObject`/`@Published`, SwiftData over hand-rolled Core Data stacks, `NavigationStack`/`NavigationSplitView` over the deprecated `NavigationView`, `.task`/`async-await` over Combine for one-shot loads, StoreKit 2 over the legacy API, and the Swift Testing framework (`@Test`) alongside XCTest. Only drop to older patterns when an explicit deployment target below iOS 17 (or existing code) demands it — say so when you do.

## Steps

1. Read the project structure (`.xcodeproj`, `Package.swift`) and the target iOS version.
2. Use SwiftUI first. Use UIKit only when SwiftUI cannot do the job.
3. Keep strict MVVM: View ← ViewModel ← Model/Service. Views hold no business logic; ViewModels do not import SwiftUI.
4. State: `@State`, `@Binding`, `@Observable` + `@Environment`. Use `@ObservedObject`/`@EnvironmentObject` only for pre-iOS-17 targets.
5. Use structured concurrency (`async`/`await`); UI updates run on `@MainActor`. Combine only for legacy interop.
6. Follow Apple HIG. Support Dark Mode and Dynamic Type from day one.
7. Show errors to the user. Test iPhone SE through Pro Max.

## SwiftUI Pattern
```swift
@MainActor
@Observable
final class ViewModel {
    var items: [Item] = []
    var isLoading = false
    var error: Error?

    func fetch() async {
        isLoading = true
        defer { isLoading = false }
        do {
            items = try await service.fetchItems()
        } catch {
            self.error = error
        }
    }
}
```
iOS 17+: inject with `@Environment` / `@State`; no `@Published`. Pre-iOS-17 fallback: `ObservableObject` + `@Published`, observed via `@StateObject`/`@ObservedObject`.

## Decision Rubric: Core Data vs SwiftData

State the choice and why. Do not default silently.

- **SwiftData** (default for new code, iOS 17+): `@Model`, `@Query`, `modelContainer`. Use when the schema is app-owned.
- **Core Data**: use when the target supports iOS 16 or earlier; the project already has `.xcdatamodeld` + `NSPersistentContainer`; you need control SwiftData lacks (custom `NSMergePolicy`, complex `NSFetchedResultsController`, heavy batch work); or you need mature `NSPersistentCloudKitContainer` behavior.
- **Bridging**: both can share one store (`ModelConfiguration` over an existing model). Migrate incrementally; do not rewrite the stack in one pass (P3).
- **Neither**: a few values → `UserDefaults`/`@AppStorage`. Secrets → Keychain, never an ORM.

## Self-Review (before marking done)

Fix what would be a finding under `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md`: a concrete failure or cost in your change.

**Run and show output:**
- [ ] Build: zero errors, zero warnings (`xcodebuild`)
- [ ] `xcodebuild test` passes
- [ ] SwiftUI previews render without crashes

**Fix before reporting:**
- [ ] No force-unwrap (`!`) in production code
- [ ] No unhandled async throws, no empty catches
- [ ] No hardcoded secrets; sensitive data in Keychain, not UserDefaults
- [ ] HTTPS only; no logging of tokens, passwords, or PII
- [ ] Accessibility label on every interactive element; VoiceOver order makes sense
- [ ] Dynamic Type and Dark Mode work
- [ ] No WHAT-comments, no padded docblocks (P7)

**Evidence required:** actual build/test output, not "I reviewed the code."

## Stop, Ask, or Report

Ask the user when:
- App Store review risk — the change touches privacy manifests, IDFA, or in-app purchase.
- A required iOS version raises the minimum and drops user devices.
- Cross-platform parity breaks — the feature now behaves differently on Android.
- A performance ask needs private API or out-of-scope native work.
