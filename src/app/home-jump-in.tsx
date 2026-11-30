import { ActionCard } from './component-card.tsx'
import palette from './assets/icon-jump-foundations.svg'
import component from './assets/icon-jump-components.svg'
import proposals from './assets/icon-jump-proposals.svg'
import completeness from './assets/icon-jump-completeness.svg'
import './home-jump-in.css'

const destinations = [
  { id: 'foundations', title: 'Foundations', icon: palette,
    description: 'Colours, type, elevation, spacing and icons. Browse tokens and their checks.' },
  { id: 'components', title: 'Components', icon: component,
    description: 'Browse reusable components, their documentation and accessibility guidance.' },
  { id: 'proposals', title: 'Proposals', icon: proposals,
    description: 'Suggest a change or review open decisions in the workspace.' },
  { id: 'completeness', title: 'Completeness', icon: completeness,
    description: 'See which components have accessibility guidance and what still needs documenting.' },
] as const

export function HomeJumpIn() {
  return <section className="home-jump-in" aria-labelledby="home-jump-in-title">
    <h2 id="home-jump-in-title">Jump in</h2>
    <ul className="home-jump-in-grid">{destinations.map(({ id, title, description, icon }) =>
      <ActionCard key={id} title={title} description={description} icon={icon} accent={id !== 'components'} href={`#${id}`} />)}
    </ul>
  </section>
}
