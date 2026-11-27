import Icon from './Icon'

const STEPS = ['Giỏ hàng', 'Đặt hàng', 'Hoàn tất']

/** Thanh các bước mua hàng. step: 1 giỏ hàng, 2 đặt hàng, 3 hoàn tất */
export default function CheckoutSteps({ step }: { step: 1 | 2 | 3 }) {
  return (
    <ol className="steps" aria-label="Các bước mua hàng">
      {STEPS.map((label, i) => {
        const n = i + 1
        const state = n < step ? 'done' : n === step ? 'on' : ''
        return (
          <li key={label} className={'step ' + state} aria-current={n === step ? 'step' : undefined}>
            <span className="step-dot">{n < step ? <Icon name="check" size={14} /> : n}</span>
            <span className="step-label">{label}</span>
          </li>
        )
      })}
    </ol>
  )
}
