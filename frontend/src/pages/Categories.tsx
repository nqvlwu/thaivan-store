import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../api'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import type { Category } from '../types'

export default function Categories() {
  const toast = useToast()
  const [list, setList] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Partial<Category> | null>(null)

  const load = useCallback(async () => {
    try { setList(await api<Category[]>('/categories')) }
    catch (e) { setError((e as Error).message) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    const body = { name: editing.name ?? '', parentId: editing.parentId ?? null, sortOrder: editing.sortOrder ?? 0, isActive: editing.isActive ?? true }
    try {
      if (editing.id) await api(`/categories/${editing.id}`, { method: 'PUT', body })
      else await api('/categories', { method: 'POST', body })
      toast.push('ok', editing.id ? 'Đã lưu danh mục' : 'Đã thêm danh mục')
      setEditing(null); await load()
    } catch (err) { setError((err as Error).message) }
  }

  async function remove(c: Category) {
    if (!confirm(`Xóa danh mục "${c.name}"? Sản phẩm thuộc danh mục này sẽ chuyển thành "Chưa phân loại".`)) return
    try { await api(`/categories/${c.id}`, { method: 'DELETE' }); toast.push('ok', 'Đã xóa danh mục'); await load() }
    catch (e) { toast.push('err', (e as Error).message) }
  }

  return (
    <>
      <PageHeader title="Danh mục" subtitle="Nhóm sản phẩm để khách dễ tìm trên website">
        <button className="btn primary" onClick={() => { setError(''); setEditing({ isActive: true, sortOrder: 0 }) }}>
          <Icon name="plus" size={16} />Thêm danh mục
        </button>
      </PageHeader>

      <section className="card flush">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Tên danh mục</th><th>Danh mục cha</th><th className="r">Sản phẩm</th><th>Hiển thị</th><th className="actions-col" /></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={5} className="muted center">Đang tải...</td></tr>}
              {!loading && list.length === 0 && (
                <tr><td colSpan={5} className="empty"><Icon name="folder" size={28} /><p>Chưa có danh mục nào. Bấm "Thêm danh mục" để tạo.</p></td></tr>
              )}
              {list.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td>{list.find((x) => x.id === c.parentId)?.name ?? <span className="muted">Không có</span>}</td>
                  <td className="r">{c.productCount}</td>
                  <td><span className={'badge ' + (c.isActive ? 'ok' : 'neutral')}>{c.isActive ? 'Đang hiện' : 'Đang ẩn'}</span></td>
                  <td className="actions-col">
                    <button className="icon-btn" aria-label={`Sửa ${c.name}`} title="Sửa" onClick={() => { setError(''); setEditing(c) }}><Icon name="edit" /></button>
                    <button className="icon-btn danger" aria-label={`Xóa ${c.name}`} title="Xóa" onClick={() => remove(c)}><Icon name="trash" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editing && (
        <Modal title={editing.id ? 'Sửa danh mục' : 'Thêm danh mục'} onClose={() => setEditing(null)} size="sm"
          footer={<><button type="button" className="btn" onClick={() => setEditing(null)}>Hủy</button><button className="btn primary" form="category-form">Lưu danh mục</button></>}>
          <form id="category-form" onSubmit={save} className="form">
            <label className="field"><span>Tên danh mục</span>
              <input value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required autoFocus />
            </label>
            <label className="field"><span>Danh mục cha</span>
              <select value={editing.parentId ?? ''} onChange={(e) => setEditing({ ...editing, parentId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Không có</option>
                {list.filter((c) => c.id !== editing.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="field"><span>Thứ tự hiển thị</span>
              <input type="number" value={editing.sortOrder ?? 0} onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })} />
            </label>
            <label className="check"><input type="checkbox" checked={editing.isActive ?? true} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} />Hiển thị trên website</label>
            {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}
          </form>
        </Modal>
      )}
    </>
  )
}
