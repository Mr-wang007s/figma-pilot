import { registerHandler } from './index.js';

export function registerVariablesHandlers(): void {
  registerHandler('GET_VARIABLES', async () => {
    const collections = figma.variables.getLocalVariableCollections();
    return {
      collections: collections.map((coll) => ({
        id: coll.id,
        name: coll.name,
        modes: coll.modes.map((m) => ({ modeId: m.modeId, name: m.name })),
        variableIds: coll.variableIds,
        variables: coll.variableIds.map((vid) => {
          const v = figma.variables.getVariableById(vid);
          if (!v) return { id: vid, error: 'not found' };
          return {
            id: v.id,
            name: v.name,
            resolvedType: v.resolvedType,
            description: v.description,
            valuesByMode: Object.fromEntries(
              coll.modes.map((m) => [m.modeId, v.valuesByMode[m.modeId]])
            ),
          };
        }),
      })),
    };
  });

  registerHandler('SET_VARIABLES', async (params) => {
    const { operations } = params as {
      operations: Array<{
        action: 'create' | 'update' | 'delete';
        collectionName?: string;
        collectionId?: string;
        variableName?: string;
        variableId?: string;
        variableType?: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN';
        value?: unknown;
        modeName?: string;
      }>;
    };

    const results: Array<{ action: string; success: boolean; id?: string; error?: string }> = [];

    for (const op of operations) {
      try {
        switch (op.action) {
          case 'create': {
            if (op.collectionName && !op.variableName) {
              const coll = figma.variables.createVariableCollection(op.collectionName);
              results.push({ action: 'create_collection', success: true, id: coll.id });
            } else if (op.variableName && op.collectionId && op.variableType) {
              const resolvedType = op.variableType as VariableResolvedDataType;
              const v = figma.variables.createVariable(op.variableName, op.collectionId, resolvedType);
              if (op.value !== undefined) {
                const coll = figma.variables.getVariableCollectionById(op.collectionId);
                if (coll) {
                  const modeId = op.modeName
                    ? coll.modes.find((m) => m.name === op.modeName)?.modeId || coll.modes[0].modeId
                    : coll.modes[0].modeId;
                  v.setValueForMode(modeId, op.value as VariableValue);
                }
              }
              results.push({ action: 'create_variable', success: true, id: v.id });
            }
            break;
          }
          case 'update': {
            if (op.variableId && op.value !== undefined) {
              const v = figma.variables.getVariableById(op.variableId);
              if (!v) throw new Error(`Variable not found: ${op.variableId}`);
              const coll = figma.variables.getVariableCollectionById(v.variableCollectionId);
              if (coll) {
                const modeId = op.modeName
                  ? coll.modes.find((m) => m.name === op.modeName)?.modeId || coll.modes[0].modeId
                  : coll.modes[0].modeId;
                v.setValueForMode(modeId, op.value as VariableValue);
              }
              results.push({ action: 'update_variable', success: true, id: v.id });
            }
            break;
          }
          case 'delete': {
            if (op.variableId) {
              const v = figma.variables.getVariableById(op.variableId);
              if (v) v.remove();
              results.push({ action: 'delete_variable', success: true, id: op.variableId });
            } else if (op.collectionId) {
              const coll = figma.variables.getVariableCollectionById(op.collectionId);
              if (coll) coll.remove();
              results.push({ action: 'delete_collection', success: true, id: op.collectionId });
            }
            break;
          }
        }
      } catch (e) {
        results.push({ action: op.action, success: false, error: (e as Error).message });
      }
    }

    return { results };
  });
}
