#!/usr/bin/env node
/**
 * pm-sync.js — Project Management state sync on SessionStart and Stop
 * Ensures PM dashboards stay current and state.yaml timestamps are updated
 *
 * On SessionStart: validates state.yaml exists, reports active feature count
 * On Stop: updates timestamps and flags stale features
 */

const fs = require('fs');
const path = require('path');
const { getProjectDir, output, readStdinJsonSync, hookGuard, hookFailed } = require('./_common.js');

hookGuard('pm-sync', { every: true });

async function main() {
  const projectDir = getProjectDir();
  const stateFile = path.join(projectDir, 'docs', 'pm', 'state.yaml');

  // Exit silently if no PM system is set up
  if (!fs.existsSync(stateFile)) {
    process.exit(0);
  }

  const messages = [];

  try {
    const content = fs.readFileSync(stateFile, 'utf8');

    // Count active features (features not in "done" phase)
    const totalFeaturesMatch = content.match(/^  - id: feat-/gm);
    const totalFeatures = totalFeaturesMatch ? totalFeaturesMatch.length : 0;

    const doneMatch = content.match(/phase: done/g);
    const doneFeatures = doneMatch ? doneMatch.length : 0;

    const activeFeatures = totalFeatures - doneFeatures;

    // Count blocked stories
    const blockedMatch = content.match(/status: blocked/g);
    const blockedStories = blockedMatch ? blockedMatch.length : 0;

    // Report summary
    if (activeFeatures > 0) {
      messages.push(`PM State: ${activeFeatures} active feature(s), ${doneFeatures} done`);
      if (blockedStories > 0) {
        messages.push(
          `WARNING: ${blockedStories} blocked story/stories — run /pm for details`
        );
      }
    } else {
      if (totalFeatures > 0) {
        messages.push(`PM State: All ${totalFeatures} feature(s) completed`);
      }
    }

    // Check for stale features (updated more than 7 days ago)
    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

    // Feature blocks only, done ones skipped: a finished feature keeps its last date forever.
    const updatedMatches = content.split(/\n  - id: /).slice(1)
      .filter(block => !/^ {4}phase:\s*done\b/m.test(block))
      .map(block => block.match(/^ {4}updated:\s*"?(\d{4}-\d{2}-\d{2})/m))
      .filter(Boolean)
      .map(m => m[1]);

    for (const dateStr of updatedMatches) {
      try {
        const updatedTs = new Date(dateStr).getTime();
        if (updatedTs < sevenDaysAgo && updatedTs > 0) {
          messages.push(
            'NOTICE: Stale feature detected (not updated in 7+ days) — run /pm to review'
          );
          break;
        }
      } catch (e) {
        // Skip invalid dates
      }
    }
  } catch (e) {
    // Silently fail
  }

  // stderr with exit 0 never reaches Claude: SessionStart takes additionalContext, Stop takes systemMessage.
  if (messages.length > 0) {
    const event = (readStdinJsonSync() || {}).hook_event_name;
    output(
      event === 'SessionStart'
        ? { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: messages.join('\n') } }
        : { systemMessage: messages.join('\n') }
    );
  }

  process.exit(0);
}

main().catch((e) => {
  hookFailed('pm-sync', e);
  process.exit(0);
});
