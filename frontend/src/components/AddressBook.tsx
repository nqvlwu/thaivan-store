import '../shipping.css'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../api'
import { formatAddress, sortProvinces, useShippingOptions } from '../shippingOptions'
import type { Address } from '../types'
import AddressFields, { emptyAddress } from './AddressFields'
import type { AddressValue } from './AddressFields'
import Icon from './Icon'
import Modal from './Modal'
import { useToast } from './Toast'

interface Editing { id?: number; value: AddressValue; isDefault: boolean }

/** Sổ địa chỉ trong trang Tài khoản: thêm, sửa, xóa, đặt địa chỉ mặc định */
export default function AddressBook() {
  const toast = useToast()
  const { opts } = useShippingOptions()
  const provinces = useMemo(() => sortProvinces(opts?.provinces ?? []), [opts])
  const [list, setList] = useState<Address[] | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setList(await api<Address[]>('/store/addresses')) }
    catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { void load() }, [load])

  function openNew() {
    setError('')
    setEditing({ value: emptyAddress(), isDefault: (list?.length ?? 0) === 0 })
  }
  function openEdit(a: Address) {
    setError('')
    setEditing({
      id: a.id, isDefault: a.isDefault,
      value: { fullName: a.fullName, phone: a.phone, province: a.province, hcmArea: a.hcmArea ?? '', addressLine: a.addressLine },
    })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    const isHcm = provinces.find((p) => p.name === editing.value.province)?.region === 'HCM'
    const body = { ...editing.value, hcmArea: isHcm ? editing.value.hcmArea || null : null, isDefault: editing.isDefault }
    setBusy(true); setError('')
    try {
      if (editing.id) await api(`/store/addresses/${editing.id}`, { method: 'PUT', body })
      else await api('/store/addresses', { method: 'POST', body })
      toast.push('ok', editing.id ? 'Đã lưu địa chỉ' : 'Đã thêm địa chỉ')
      setEditing(null)
      await load()
    } catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }

  async function remove(a: Address) {
    if (!confirm('Xóa địa chỉ này khỏi sổ địa chỉ?')) return
    try { await api(`/store/addresses/${a.id}`, { method: 'DELETE' }); toast.push('ok', 'Đã xóa địa chỉ'); await load() }
    catch (e) { toast.push('err', (e as Error).message) }
  }

  async function makeDefault(a: Address) {
    try { await api(`/store/addresses/${a.id}/default`, { method: 'PUT' }); toast.push('ok', 'Đã đặt làm địa chỉ mặc định'); await load() }
    catch (e) { toast.push('err', (e as Error).message) }
  }

  return (
    <section aria-label="Sổ địa chỉ">
      <div className="addr-head">
        <h2>Sổ địa chỉ</h2>
        <button className="btn sm primary" onClick={openNew}><Icon name="plus" size={14} />Thêm địa chỉ mới</button>
      </div>

      {error && !editing && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}
      {list && list.length === 0 && (
        <div className="card muted">Bạn chưa lưu địa chỉ nào. Thêm địa chỉ để lần sau đặt hàng nhanh hơn.</div>
      )}

      <div className="addr-list">
        {list?.map((a) => (
          <div className="card addr-card" key={a.id}>
            <div className="addr-name">
              {a.fullName}<span className="muted" style={{ fontWeight: 400 }}> | {a.phone}</span>
              {a.isDefault && <span className="badge default" style={{ marginLeft: 8 }}>Mặc định</span>}
            </div>
            <div className="muted">{formatAddress(a)}</div>
            <div className="addr-actions">
              <button className="link-btn" onClick={() => openEdit(a)}>Sửa</button>
              <button className="link-btn" onClick={() => remove(a)}>Xóa</button>
              {!a.isDefault && <button className="link-btn" onClick={() => makeDefault(a)}>Đặt làm mặc định</button>}
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <Modal title={editing.id ? 'Sửa địa chỉ' : 'Thêm địa chỉ mới'} onClose={() => setEditing(null)} size="md"
          footer={<>
            {error && <div className="alert err grow" role="alert"><Icon name="alert" size={16} />{error}</div>}
            <button type="button" className="btn" onClick={() => setEditing(null)}>Hủy</button>
            <button className="btn primary" form="addr-form" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu địa chỉ'}</button>
          </>}>
          <form id="addr-form" className="form" onSubmit={save}>
            <AddressFields value={editing.value} onChange={(v) => setEditing({ ...editing, value: v })} provinces={provinces} idPrefix="book" />
            <label className="check">
              <input type="checkbox" checked={editing.isDefault} disabled={!!editing.id && editing.isDefault}
                onChange={(e) => setEditing({ ...editing, isDefault: e.target.checked })} />
              Đặt làm địa chỉ mặc định
            </label>
          </form>
        </Modal>
      )}
    </section>
  )
}
