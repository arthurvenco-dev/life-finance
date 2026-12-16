import type { DB } from './types'

/** Estado vazio antes do login. As categorias padrão são criadas no servidor ao criar o usuário. */
export function createEmptyDB(): DB {
  return {
    version: 2,
    accounts: [],
    categories: [],
    transactions: [],
    recurrings: [],
    goals: [],
    contributions: [],
    rules: [],
    investments: [],
  }
}
