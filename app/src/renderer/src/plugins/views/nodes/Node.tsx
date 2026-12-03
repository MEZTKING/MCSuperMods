/**
 * The dispatcher of the view kit (ADR 0137 D3; B851): a node's `type` to its component, one file
 * a node. An unknown type is shown as text, never run. Memoised on the node object, so the
 * parts of a tree that did not change (`shareUnchanged`) are not drawn again.
 *
 * @packageDocumentation
 */

import type { ViewNode } from '@msm/plugin-api';
import { type ComponentType, memo, type ReactNode } from 'react';
import { Button } from './Button';
import { Canvas } from './Canvas';
import { ColourField } from './ColourField';
import { Column } from './Column';
import { Heading } from './Heading';
import type { KitHost, NodeProps } from './kit';
import { Link } from './Link';
import { List } from './List';
import { LiveView } from './LiveView';
import { MoreOptions } from './MoreOptions';
import { Notice } from './Notice';
import { NumberField } from './NumberField';
import { Picture } from './Picture';
import { Row } from './Row';
import { Section } from './Section';
import { Select } from './Select';
import { Slider } from './Slider';
import { Table } from './Table';
import { Tabs } from './Tabs';
import { Text } from './Text';
import { TextField } from './TextField';
import { TexturePicker } from './TexturePicker';
import { ThingPicker } from './ThingPicker';
import { Toggle } from './Toggle';

/** Every node of kit version 1 by its `type`. */
export const NODE_COMPONENTS: Readonly<Record<string, ComponentType<NodeProps<never>>>> =
  Object.freeze({
    Column,
    Row,
    Section,
    Heading,
    Text,
    Notice,
    Button,
    Toggle,
    TextField,
    NumberField,
    Slider,
    Select,
    ColourField,
    ThingPicker,
    TexturePicker,
    List,
    Table,
    Tabs,
    Picture,
    Canvas,
    LiveView,
    MoreOptions,
    Link,
  });

/** The nodes that need an `id` to work (they send events or are named by one). */
const NEEDS_ID = new Set([
  'Button',
  'Toggle',
  'TextField',
  'NumberField',
  'Slider',
  'Select',
  'ColourField',
  'ThingPicker',
  'TexturePicker',
  'Tabs',
  'Canvas',
]);

/** One node of a tree. */
export const NodeView = memo(function NodeView({ node, kit, path }: NodeProps<ViewNode>) {
  const type = (node as { type?: unknown } | null)?.type;
  const View =
    typeof type === 'string' && Object.hasOwn(NODE_COMPONENTS, type)
      ? NODE_COMPONENTS[type]
      : undefined;
  if (View === undefined || (NEEDS_ID.has(String(type)) && typeof node.id !== 'string')) {
    return (
      <p className="text-muted text-sm" data-testid="view-unknown">
        A part MCSuperMods cannot show: {typeof type === 'string' ? type : 'no type'}
      </p>
    );
  }
  return <View node={node as never} kit={kit} path={path} />;
});

/** The children of a node, keyed by id where they have one. */
export function nodeList(list: unknown, path: string, kit: KitHost): ReactNode {
  if (!Array.isArray(list)) return null;
  return list.map((child: ViewNode, index) => {
    const id = (child as { id?: unknown } | null)?.id;
    return (
      <NodeView
        key={typeof id === 'string' ? `#${id}` : index}
        node={child}
        kit={kit}
        path={path === '' ? String(index) : `${path}.${index}`}
      />
    );
  });
}
