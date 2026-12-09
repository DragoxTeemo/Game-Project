import { runCombatSmokeTest } from "../src/combat/CombatDebugHarness.js";

try {
    const result = await runCombatSmokeTest();
    console.log(`Combat smoke test passed: ${result.checks} checks (${result.storyEvents.join(", ")}).`);
} catch (error) {
    console.error(error);
    process.exitCode = 1;
}
