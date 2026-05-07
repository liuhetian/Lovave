import { api } from './client'
import type { CanvasDoc, ProjectInfo } from '../types'

export const listProjects = () => api<ProjectInfo[]>('/api/projects')

export const createProject = (name: string) =>
  api<ProjectInfo>('/api/projects', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })

export const deleteProject = (name: string) =>
  api<void>(`/api/projects/${encodeURIComponent(name)}`, {
    method: 'DELETE',
  })

export const getCanvas = (name: string) =>
  api<CanvasDoc>(`/api/projects/${encodeURIComponent(name)}/canvas`)

export const putCanvas = (name: string, doc: CanvasDoc) =>
  api<CanvasDoc>(`/api/projects/${encodeURIComponent(name)}/canvas`, {
    method: 'PUT',
    body: JSON.stringify(doc),
  })

export const uploadToProject = (name: string, file: File) => {
  const fd = new FormData()
  fd.append('file', file)
  return api<{ filename: string; url: string }>(
    `/api/projects/${encodeURIComponent(name)}/uploads`,
    { method: 'POST', body: fd },
  )
}
