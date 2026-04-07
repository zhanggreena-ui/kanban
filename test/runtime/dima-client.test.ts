import { describe, expect, it } from "vitest";

import { DimaClient } from "../../src/dima/dima-client";

// ---------------------------------------------------------------------------
// Real API integration tests for DimaClient
//
// These tests make real HTTP calls to the Dima OpenAPI gateway with signed
// headers. They verify the full round-trip: credential decryption → signature
// generation → HTTP request → response parsing → field mapping.
// ---------------------------------------------------------------------------

const TEST_STAFF_ID = "063521";
const TEST_WORK_ITEM_ID = "2026040300115137431";

function createClient(): DimaClient {
	return new DimaClient({ staffId: TEST_STAFF_ID });
}

describe("DimaClient.getDimaDetailById (real API)", () => {
	it("fetches a real work item and returns a valid DimaDetailResponse", async () => {
		const client = createClient();

		console.log("\n--- Request ---");
		console.log(`  staffId:    ${TEST_STAFF_ID}`);
		console.log(`  workItemId: ${TEST_WORK_ITEM_ID}`);
		console.log(
			`  url:        https://devapi.alipay.com/arkcooprod/openapi/workItem/basic/query?workItemId=${TEST_WORK_ITEM_ID}`,
		);

		const result = await client.getDimaDetailById({ dimaId: TEST_WORK_ITEM_ID });

		console.log("\n--- Response ---");
		console.log(JSON.stringify(result, null, 2));

		// Structural assertions
		expect(result).toBeDefined();
		expect(result.ok).toBe(true);
		expect(result.task).not.toBeNull();
		// biome-ignore lint/style/noNonNullAssertion: guaranteed by assertion above
		const task = result.task!;

		expect(task.workItemId).toBe(TEST_WORK_ITEM_ID);
		expect(typeof task.subject).toBe("string");
		expect(task.subject.length).toBeGreaterThan(0);
		expect(typeof task.content).toBe("string");

		if (task.status !== undefined) {
			expect(typeof task.status).toBe("string");
		}
		if (task.priority !== undefined) {
			expect(typeof task.priority).toBe("string");
		}

		console.log("\n--- Mapped Task ---");
		console.log(`  workItemId: ${task.workItemId}`);
		console.log(`  subject:    ${task.subject}`);
		console.log(
			`  content:    ${task.content?.substring(0, 200)}${task.content?.length && task.content.length > 200 ? "..." : ""}`,
		);
		console.log(`  status:     ${task.status ?? "(none)"}`);
		console.log(`  priority:   ${task.priority ?? "(none)"}`);
	}, 30_000);
});

describe("DimaClient.queryUserDima (real API)", () => {
	it("fetches work items for a user and returns a valid DimaQueryResponse", async () => {
		const client = createClient();

		console.log("\n--- Request ---");
		console.log(`  staffId: ${TEST_STAFF_ID}`);
		console.log(`  query:   (none — fetch all)`);

		const result = await client.queryUserDima();

		console.log("\n--- Response ---");
		console.log(JSON.stringify(result, null, 2));

		// Structural assertions
		expect(result).toBeDefined();
		expect(result.ok).toBe(true);
		expect(Array.isArray(result.tasks)).toBe(true);
		expect(typeof result.total).toBe("number");
		expect(result.total).toBeGreaterThanOrEqual(0);

		// Each task should have the expected shape
		for (const task of result.tasks) {
			expect(typeof task.workItemId).toBe("string");
			expect(task.workItemId.length).toBeGreaterThan(0);
			expect(typeof task.subject).toBe("string");
		}

		console.log(`\n--- Summary: ${result.tasks.length} tasks (total: ${result.total}) ---`);
		for (const task of result.tasks.slice(0, 5)) {
			console.log(`  [${task.workItemId}] ${task.subject} (${task.status ?? "?"} / ${task.priority ?? "?"})`);
		}
		if (result.tasks.length > 5) {
			console.log(`  ... and ${result.tasks.length - 5} more`);
		}
	}, 30_000);

	it("supports keyword search", async () => {
		const client = createClient();
		const keyword = "kanban";

		console.log("\n--- Request ---");
		console.log(`  staffId: ${TEST_STAFF_ID}`);
		console.log(`  query:   "${keyword}"`);

		const result = await client.queryUserDima({ keyword });

		console.log("\n--- Response ---");
		console.log(JSON.stringify(result, null, 2));

		expect(result).toBeDefined();
		expect(result.ok).toBe(true);
		expect(Array.isArray(result.tasks)).toBe(true);

		console.log(`\n--- Search results for "${keyword}": ${result.tasks.length} tasks ---`);
		for (const task of result.tasks) {
			console.log(`  [${task.workItemId}] ${task.subject}`);
		}
	}, 30_000);
});
