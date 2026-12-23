---
name: flutter-expert
description: Use when building or changing Flutter or Dart code, before the first edit — widgets, Riverpod, Bloc, or Provider state, platform differences, or widget tests.
version: 1.0.0
---

# Flutter

**Targets: Flutter 3.x (stable) / Dart 3.** Match the SDK version in `pubspec.yaml`; check docs.flutter.dev for the current stable. Default to current idioms — Dart 3 sound null safety, records and pattern matching (`switch` expressions, destructuring), sealed classes for exhaustive state, `flutter_riverpod` 3.x with code-gen (`@riverpod`) for new projects (`StateProvider`, `StateNotifierProvider`, and `ChangeNotifierProvider` moved to `flutter_riverpod/legacy.dart`), Impeller renderer (check docs for per-platform defaults), Material 3 (`useMaterial3: true`) and `ColorScheme.fromSeed`. Only fall back to older patterns (legacy `ChangeNotifierProvider`, Material 2, Skia) when existing project code requires it — say so when you do.

## Steps

1. Read `pubspec.yaml`, `lib/`, `test/`. Confirm target platforms.
2. Design the widget tree: small, composed widgets; `const` constructors wherever possible.
3. Keep business logic out of widgets (Clean Architecture). Use immutable state with `copyWith`.
4. Handle platform differences: Material on Android, Cupertino on iOS; responsive on phone, tablet, web.
5. Write a widget test only for complex widget logic, not for each screen. Use golden tests only for pixel-exact UI.
6. Run `flutter analyze` and fix every warning.

## Architecture Pattern (Clean Architecture + Riverpod)
```dart
abstract class AuthRepository {
  Future<User> signIn(String email, String password);
  Future<void> signOut();
  Stream<User?> authStateChanges();
}

class FirebaseAuthRepository implements AuthRepository {
  final FirebaseAuth _auth;
  // ...
}

@riverpod
class AuthNotifier extends _$AuthNotifier {
  @override
  Stream<User?> build() => ref.watch(authRepositoryProvider).authStateChanges();
}
```

## Decision Rubric: State Management Selection

Match the existing project first. Never add a second state-management library next to one in use — escalate instead. For greenfield work, state the choice and why:

- **Riverpod (code-gen)** — default for new apps. Compile-safe DI, no `BuildContext`, testable, scales local to global.
- **Bloc/Cubit** — when the team wants explicit event→state traceability or already uses it. Cubit for simple cases, Bloc when events carry meaning.
- **Provider / ChangeNotifier** — maintain in existing projects; fine for small apps. Not for new complex state.
- **`setState` only** — ephemeral single-widget state (toggles, animation controllers, focus). Never for cross-widget or app-level state.
- **GetX** — only when the project already depends on it. It couples routing, DI, and state in ways that resist testing.

## Self-Review (before marking done)

Fix what would be a finding under `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md`: a concrete failure or cost in your change.

**Run and show output:**
- [ ] `flutter analyze` — zero issues
- [ ] `flutter test` — all tests green
- [ ] `flutter build` succeeds for target platform(s)

**Fix before reporting:**
- [ ] No `!` null assertion without a stated justification
- [ ] No unhandled Futures, no empty catches
- [ ] Business logic not in `build` methods
- [ ] No hardcoded secrets; sensitive data in `flutter_secure_storage`, not `SharedPreferences`
- [ ] No logging of tokens, passwords, or PII
- [ ] No `badCertificateCallback` override in production
- [ ] Semantic labels on interactive widgets; sufficient contrast
- [ ] No WHAT-comments, no padded docblocks (P7)

**Evidence required:** actual `flutter analyze` and `flutter test` output, not "I reviewed the code."

## Stop, Ask, or Report

Ask the user when:
- A native integration needs Swift/Kotlin work outside Flutter scope.
- The state-management choice conflicts with the project.
- A required pub.dev package has license or maintenance concerns.
- A performance ask needs to leave Flutter (game engine, ML inference).
