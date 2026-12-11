import { EmptyState } from '../ui/ui'

/** Pantalla provisional mientras se construye el resto de la v1. */
export default function Soon({ title }: { title: string }) {
  return <EmptyState title={title} message="Esta sección se está construyendo." />
}
