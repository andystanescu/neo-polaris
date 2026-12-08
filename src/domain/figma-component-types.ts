import { makeComponentVersion, makeIconButtonVersion, makeTextInputFamily, type ComponentType } from './component-editor.ts'
import type { ComponentBehaviours } from './component-states.ts'
import type { Foundations } from './foundations.ts'
import { makeFilterDesignVersion } from './filter-tag-design.ts'
import type { ComponentVersion, Entity } from './project.ts'
import { makeSegmentVersion } from './segmented-pattern.ts'
import { figmaInputVersion, figmaTextInputId, makeTextInputVersion, type InputFormat } from './text-input-design.ts'

const libraryKey = '6eQHhPZIzeMDLg1kzTbUL4'

// Source nodes stay stable when a draft is renamed in either library.
const typeNodes: Record<ComponentType, readonly string[]> = {
  Button: ['6:302', '7:164', '337:100', '240:92', '294:116', '317:185'],
  'Text Input': ['7:205', '17:346', '17:384', '255:39966', '53:123', '66:103'],
  Switch: ['7:308'],
  'List Item': [
    '480:367', '9:226', '9:317', '55:180', '73:7566', '82:86', '105:34', '114:1123', '133:80', '168:184',
    '304:141', '304:55', '208:158', '219:126', '25:601', '26:817', '326:131', '326:160',
    '9:262', '294:172', '294:197', '93:432', '431:223', '141:183', '141:351', '305:99', '209:145',
    '240:171', '185:291', '532:203', '73:7563', '20:399', '9:316', '55:363', '66:193', '66:224',
    '82:83', '93:486', '106:94', '123:106', '152:24745', '167:163', '302:112', '208:85', '229:101', '240:81', '24:536',
  ],
  Tag: ['496:150'],
  Segment: ['240:47', '7:333', '480:383', '417:1449', '133:95'],
  'Choice Control': ['7:283', '17:301'],
  Select: ['7:230', '533:546', '24:581', '523:564'],
  Tab: ['9:181'],
  Card: ['9:288', '141:295', '9:287', '66:150', '25:775', '45:98'],
  Badge: ['9:194', '9:221', '350:99', '185:74'],
  Message: ['18:365', '18:397', '20:500', '24:463', '26:762'],
  Dialog: ['9:321', '53:124'],
  Tooltip: ['18:313'],
  'File Upload': ['124:198'],
  Progress: ['19:367'],
  Skeleton: ['19:371', '19:372'],
  Avatar: ['19:345'],
}

const typesByNode = new Map(Object.entries(typeNodes).flatMap(([type, nodes]) =>
  nodes.map(node => [node, type as ComponentType] as const)))

function libraryNode(entity: Entity) {
  if (entity.kind !== 'component' || !entity.figmaDraft) return
  const prefix = 'figma-' + libraryKey + '-'
  const source = entity.id.startsWith(prefix) ? /^(\d+)-(\d+)(?:-component)?$/.exec(entity.id.slice(prefix.length)) : null
  if (source) return source[1] + ':' + source[2]
  try {
    const url = new URL(entity.figmaDraft.url)
    const path = url.pathname.split('/')
    if (['www.figma.com', 'figma.com'].includes(url.hostname) && path[1] === 'design' && path[2] === libraryKey) {
      return url.searchParams.get('node-id')?.replace('-', ':')
    }
  } catch { /* Drafts with unknown sources remain unassigned. */ }
}

export function figmaComponentType(entity: Entity): ComponentType | undefined {
  const node = libraryNode(entity)
  return node ? typesByNode.get(node) : undefined
}

const sourceStateDetails: Readonly<Partial<Record<string, readonly string[]>>> = {
  '9:227': ['Current', 'Focus visible'],
  '301:197': ['Current'],
  '301:62': ['Current', 'Complete'],
  '17:302': ['Selected', 'Focus visible'],
  '417:1849': ['Selected', 'Focus visible'],
  '294:492': ['Expanded', 'Collapsed'],
  '20:400': ['Open', 'Closed', 'Focus visible'],
  '20:455': ['Open', 'Closed'],
  '317:239': ['Open', 'Closed'],
  '317:195': ['Open', 'Closed', 'Selected'],
  '317:338': ['Open', 'Closed'],
  '20:500': ['Empty'],
  '133:98': ['Selected', 'Focus visible'],
  '326:131': ['Current'],
  '326:160': ['Current'],
  '124:198': ['Dragging', 'Valid drop target', 'Invalid drop target'],
  '219:253': ['Dragging'],
}

export function figmaSourceStateDetails(entity: Entity): readonly string[] {
  return sourceStateDetails[libraryNode(entity) ?? ''] ?? []
}

const behavioursByNode: Readonly<Partial<Record<string, ComponentBehaviours>>> = {
  '337:100': { disclosure: true }, '294:116': { disclosure: true }, '317:185': { disclosure: true },
  '7:283': { mixed: true }, '17:301': { radio: true },
  '480:367': { selectable: true }, '9:226': { navigation: true }, '55:180': { selectable: true },
  '73:7566': { selectable: true }, '82:86': { selectable: true }, '219:126': { selectable: true },
  '25:601': { selectable: true }, '326:131': { actionable: true }, '326:160': { actionable: true },
  '9:262': { navigation: true }, '294:172': { navigation: true }, '294:197': { navigation: true },
  '532:203': { selectable: true }, '20:399': { actionable: true }, '66:224': { disclosure: true },
  '240:81': { selectable: true }, '24:536': { selectable: true },
  '9:287': { actionable: true }, '66:150': { selectable: true }, '25:775': { selectable: true }, '45:98': { actionable: true },
  '9:194': { status: true }, '9:221': { status: true },
  '18:365': { dismissible: true }, '9:321': { dismissible: true }, '53:124': { dismissible: true },
  '124:198': { multiple: true },
}

export function mappedFigmaComponentDraft(entity: Entity, foundations: Foundations): ComponentVersion | undefined {
  const node = libraryNode(entity)
  const type = node && typesByNode.get(node)
  if (!node || !type) return
  if (node === '7:164') return makeIconButtonVersion(entity.id, foundations)
  if (node === '496:150') return makeFilterDesignVersion(entity.id, 'Accessibility', foundations, false)
  if (type === 'Text Input') {
    if (entity.id === figmaTextInputId) return makeTextInputFamily(entity.id, 'Component name', foundations)
    const input = figmaInputVersion(entity.id, foundations)
    if (input) return input
    const format: InputFormat = node === '53:123' ? 'colour' : node === '66:103' ? 'number'
      : node === '17:346' ? 'textarea' : node === '17:384' ? 'search' : node === '255:39966' ? 'password' : 'text'
    const version = makeTextInputVersion(entity.id, entity.name, foundations, format)
    return { ...version, editor: { ...version.editor!, inputVariants: { Default: format }, inputFormatDefaults: { Default: format } } }
  }
  const label = entity.figmaDraft?.properties.find(property => property.name === 'Label' && property.type === 'TEXT')?.defaultValue
  const content = typeof label === 'string' && label.trim() ? label : entity.name
  const version = type === 'Segment' ? makeSegmentVersion(entity.id, content, foundations) : makeComponentVersion(entity.id, content, type)
  const behaviours = behavioursByNode[node]
  if (!behaviours || !version.editor) return version
  return { ...version, editor: { ...version.editor,
    variantBehaviours: Object.fromEntries(version.editor.variants.map(variant =>
      [variant, { ...version.editor?.variantBehaviours?.[variant], ...behaviours }])),
  } }
}
