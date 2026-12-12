// Una función por operación: las pantallas no hablan con Supabase directamente,
// así las pruebas pueden reemplazar solo esta capa. Cada archivo agrupa un tema.
export * from './core'
export * from './account'
export * from './codes'
export * from './team'
export * from './exercises'
export * from './planner'
export * from './student'
export * from './coach'
