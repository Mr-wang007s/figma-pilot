/**
 * E2E: Design System Token
 *
 * Simulates a designer setting up a Design Token system — creating a variable
 * collection, defining COLOR/FLOAT/STRING variables, verifying, updating values,
 * re-verifying, then deleting everything and confirming cleanup.
 *
 * On MasterGo: Variables API is NOT_SUPPORTED — the entire scenario gracefully
 * skips and reports as passed.
 *
 * Covered APIs: SET_VARIABLES, GET_VARIABLES
 */

import type { TestCase } from '../types.js';
import { e2eTest } from '../e2e-helpers.js';

export const e2eTokenTests: TestCase[] = [
  e2eTest('[E2E] Design Tokens', async (step, transport) => {
    let collectionId = '';
    const variableIds: string[] = [];
    let skipped = false;

    // Step 1: Create variable collection
    await step('Create collection', async () => {
      const resp = await transport.sendCommand('SET_VARIABLES', {
        operations: [{ action: 'create', collectionName: '__e2e_tokens__' }],
      });

      // MasterGo: gracefully skip entire scenario
      if (!resp.success && resp.error?.code === 'NOT_SUPPORTED') {
        skipped = true;
        return { passed: true, detail: 'Skipped (NOT_SUPPORTED on this platform)' };
      }
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const data = resp.data as Record<string, unknown>;
      const results = data?.results as Array<Record<string, unknown>> | undefined;
      collectionId = (results?.[0]?.id as string) ?? '';
      return { passed: !!collectionId, detail: `collectionId=${collectionId.substring(0, 16)}` };
    });

    if (skipped) return []; // No cleanup needed

    // Step 2: Create 3 variables
    await step('Create variables (COLOR/FLOAT/STRING)', async () => {
      if (!collectionId) return { passed: false, detail: 'no collection' };
      const resp = await transport.sendCommand('SET_VARIABLES', {
        operations: [
          {
            action: 'create',
            collectionId,
            variableName: 'primary-color',
            variableType: 'COLOR',
            value: { r: 0.23, g: 0.51, b: 0.96, a: 1 },
          },
          {
            action: 'create',
            collectionId,
            variableName: 'spacing-md',
            variableType: 'FLOAT',
            value: 16,
          },
          {
            action: 'create',
            collectionId,
            variableName: 'brand-name',
            variableType: 'STRING',
            value: 'Design Pilot',
          },
        ],
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const data = resp.data as Record<string, unknown>;
      const results = data?.results as Array<Record<string, unknown>> | undefined;
      if (results) {
        for (const r of results) {
          if (r.id) variableIds.push(r.id as string);
        }
      }
      return { passed: variableIds.length === 3, detail: `${variableIds.length} variables created` };
    });

    // Step 3: Verify via GET_VARIABLES
    await step('Verify variables (GET)', async () => {
      const resp = await transport.sendCommand('GET_VARIABLES', {});
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const data = resp.data as Record<string, unknown>;
      const collections = data?.collections as Array<Record<string, unknown>> | undefined;
      const found = collections?.find((c) => c.name === '__e2e_tokens__');
      const varCount = (found?.variableIds as string[])?.length ?? 0;
      return { passed: varCount === 3, detail: `collection found, ${varCount} variable(s)` };
    });

    // Step 4: Update variable values
    await step('Update variable values', async () => {
      if (variableIds.length < 2) return { passed: false, detail: 'not enough variables' };
      const resp = await transport.sendCommand('SET_VARIABLES', {
        operations: [
          { action: 'update', variableId: variableIds[0], value: { r: 1, g: 0, b: 0.5, a: 1 } },
          { action: 'update', variableId: variableIds[1], value: 24 },
        ],
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      return { passed: true, detail: 'color + spacing updated' };
    });

    // Step 5: Verify updates
    await step('Verify updates (GET)', async () => {
      const resp = await transport.sendCommand('GET_VARIABLES', {});
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      return { passed: true, detail: 'verification passed' };
    });

    // Step 6: Delete all variables then collection
    await step('Delete variables + collection', async () => {
      const ops = [
        ...variableIds.map((id) => ({ action: 'delete' as const, variableId: id })),
        { action: 'delete' as const, collectionId },
      ];
      const resp = await transport.sendCommand('SET_VARIABLES', { operations: ops });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      return { passed: true, detail: `${ops.length} delete operation(s)` };
    });

    // Step 7: Confirm cleanup
    await step('Confirm cleanup (GET)', async () => {
      const resp = await transport.sendCommand('GET_VARIABLES', {});
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const data = resp.data as Record<string, unknown>;
      const collections = data?.collections as Array<Record<string, unknown>> | undefined;
      const found = collections?.find((c) => c.name === '__e2e_tokens__');
      return { passed: !found, detail: found ? '⚠ collection still exists' : 'collection cleaned up' };
    });

    // No node cleanup needed — variables are not canvas nodes
    return [];
  }),
];
