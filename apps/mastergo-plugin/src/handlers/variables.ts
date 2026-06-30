import { registerHandler } from './index.js';

export function registerVariablesHandlers(): void {
  registerHandler('GET_VARIABLES', async () => {
    throw Object.assign(
      new Error('Variables API is not supported in MasterGo'),
      { code: 'NOT_SUPPORTED' }
    );
  });

  registerHandler('SET_VARIABLES', async () => {
    throw Object.assign(
      new Error('Variables API is not supported in MasterGo'),
      { code: 'NOT_SUPPORTED' }
    );
  });
}
