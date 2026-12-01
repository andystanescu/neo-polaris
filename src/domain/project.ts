import { listFoundationOptions } from './foundations.ts'
import type { BreakpointToken, Foundations, PropertyValue, SpacingToken } from './foundations.ts'
import type { ComponentEditorSettings } from './component-editor.ts'
import type { IconDetails } from './icon-library.ts'

export type Kind = 'component' | 'pattern' | 'layout'
export type Purpose = string

export type Reference<K extends Kind = Kind> = {
  readonly entityId: string
  readonly versionId: string
  readonly kind: K
}

export type Entity = {
  readonly id: string
  readonly kind: Kind
  readonly name: string
  readonly figmaDraft?: { url: string; description: string; variants: string[];
    properties: { name: string; type: string; options: string[]; defaultValue?: unknown }[] }
}

type DesignContract = {
  readonly purpose: Purpose
  readonly intendedUse: string
  readonly behaviour: readonly string[]
  readonly accessibility: readonly string[]
}

export type Arrangement = {
  readonly flow: 'row' | 'column'
  readonly alignment: 'start' | 'center' | 'end' | 'stretch'
  readonly gap: SpacingToken
}

export type Region<K extends 'component' | 'pattern'> = {
  readonly id: string
  readonly accepts: {
    readonly kinds: readonly K[]
    readonly purposes: readonly Purpose[]
    readonly minItems: number
    readonly maxItems: number
  }
  readonly base: Arrangement
  readonly responsive: readonly (Arrangement & { readonly from: BreakpointToken })[]
  readonly items: readonly Reference<K>[]
}

type VersionRecord<K extends Kind> = {
  readonly id: string
  readonly entityId: string
  readonly number: string
  readonly kind: K
  readonly contract: DesignContract
  readonly properties: Readonly<Record<string, PropertyValue>>
}

export type ComponentVersion = VersionRecord<'component'> & {
  readonly editor?: ComponentEditorSettings
  readonly savedAt?: string
  readonly publishedAt?: string
  readonly structure: {
    readonly element: 'button' | 'span'
    readonly content?: string
    readonly styles: Readonly<Record<string, string>>
  }
}

export type PatternVersion = VersionRecord<'pattern'> & {
  readonly regions: readonly Region<'component'>[]
}

export type LayoutVersion = VersionRecord<'layout'> & {
  readonly regions: readonly Region<'component' | 'pattern'>[]
}

export type Version = ComponentVersion | PatternVersion | LayoutVersion

export type Project = {
  readonly schemaVersion: 1
  readonly iconDetails?: Readonly<Record<string, IconDetails>>
  readonly foundations: Foundations
  readonly entities: Readonly<Partial<Record<string, Entity>>>
  readonly versions: Readonly<Partial<Record<string, Version>>>
}

export function resolveVersion(project: Project, reference: Reference): Version {
  const entity = Object.hasOwn(project.entities, reference.entityId) ? project.entities[reference.entityId] : undefined
  const version = Object.hasOwn(project.versions, reference.versionId) ? project.versions[reference.versionId] : undefined
  if (
    entity?.id !== reference.entityId || entity.kind !== reference.kind ||
    version?.id !== reference.versionId || version.entityId !== entity.id || version.kind !== entity.kind
  ) {
    throw new Error(`Invalid ${reference.kind} reference "${reference.entityId}/${reference.versionId}"`)
  }
  return version
}

export function listPropertyTokenOptions(project: Project, owner: Reference, propertyName: string) {
  const { properties } = resolveVersion(project, owner)
  const property = Object.hasOwn(properties, propertyName) ? properties[propertyName] : undefined
  if (!property) throw new Error(`Unknown property "${owner.entityId}/${propertyName}"`)
  return property.kind === 'text' ? [] : listFoundationOptions(project.foundations, property.kind)
}
