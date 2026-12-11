/**
 * The Publish dialog's **Page** step (ADR 0152 D6): a new project's title, address with **Check
 * the name**, summary, description beside its Markdown view as Modrinth draws it, categories with
 * **Choose categories**, the licence, and the links under More options. A recorded or found
 * project keeps its page as it is on Modrinth.
 *
 * @packageDocumentation
 */

import { useId } from 'react';
import { LICENCE_CHOICES, licenceWords, OTHER_LICENCE } from '../../../publish/licence';
import { Markdown } from '../../Markdown';
import { Button } from '../../ui/Button';
import { MoreOptions } from '../../ui/MoreOptions';
import { PUBLISH_WORDS as W } from '../publish-words';
import type { PublishState } from '../use-publish';
import { FillItIn } from './FillItIn';
import { AskedLine, inputClass, StepHeading, TextField } from './parts';

function Categories(props: { state: PublishState }) {
  const { state } = props;
  const { categories, draft } = state;
  const list = categories.kind === 'done' ? categories.value : [];
  return (
    <fieldset className="flex flex-col gap-1" data-testid="publish-categories">
      <legend className="font-medium text-sm">{W.categoriesLabel}</legend>
      {list.length === 0 ? (
        <p className="text-muted text-sm" data-testid="publish-categories-chosen">
          {draft.categories.length === 0 ? W.categoriesNone : draft.categories.join(', ')}
        </p>
      ) : (
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {list.map((category) => (
            <label key={category.name} className="flex items-center gap-1 text-sm">
              <input
                type="checkbox"
                data-testid={`publish-category-${category.name}`}
                checked={draft.categories.includes(category.name)}
                onChange={(event) =>
                  state.update({
                    categories: event.target.checked
                      ? [...draft.categories, category.name]
                      : draft.categories.filter((name) => name !== category.name),
                  })
                }
              />
              {category.name.replace(/-/g, ' ')}
            </label>
          ))}
        </div>
      )}
      <div className="flex flex-col items-start gap-1">
        <Button
          data-testid="publish-choose-categories"
          disabled={categories.kind === 'asking'}
          onClick={() => void state.chooseCategories()}
        >
          {W.chooseCategories}
        </Button>
        <AskedLine
          asked={categories}
          asking={W.loadingCategories}
          testId="publish-categories-state"
        />
      </div>
    </fieldset>
  );
}

function Licence(props: { state: PublishState }) {
  const { state } = props;
  const { draft } = state;
  const id = useId();
  const own = draft.licence;
  const known = own === null || LICENCE_CHOICES.some((choice) => choice.id === own);
  return (
    <div className="flex flex-col gap-1" data-testid="publish-licence">
      <label htmlFor={id} className="font-medium text-sm">
        {W.licenceLabel}
      </label>
      {!known && own !== null && (
        <p className="text-sm" data-testid="publish-licence-own">
          {W.licenceFromMod(licenceWords(own))}
        </p>
      )}
      <select
        id={id}
        className={inputClass}
        data-testid="publish-licence-choice"
        value={own ?? ''}
        onChange={(event) => state.update({ licence: event.target.value || null })}
      >
        <option value="">…</option>
        {!known && own !== null && <option value={own}>{licenceWords(own)}</option>}
        {LICENCE_CHOICES.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.words}
          </option>
        ))}
      </select>
      {own === OTHER_LICENCE && (
        <>
          <TextField
            label={W.licenceOtherLabel}
            value={draft.licenceOther}
            testId="publish-licence-other"
            onChange={(licenceOther) => state.update({ licenceOther })}
          />
          <TextField
            label={W.licenceLinkLabel}
            value={draft.licenceLink}
            testId="publish-licence-link"
            onChange={(licenceLink) => state.update({ licenceLink })}
          />
        </>
      )}
    </div>
  );
}

export function PageStep(props: { state: PublishState }) {
  const { state } = props;
  const { draft, slugCheck } = state;
  if (draft.where !== 'new') {
    return (
      <div className="flex flex-col gap-2" data-testid="publish-step-page">
        <StepHeading>{W.pageHeading}</StepHeading>
        <p className="text-sm">{W.pageNotNew}</p>
      </div>
    );
  }
  const checked =
    slugCheck.kind === 'done' && slugCheck.value.slug === draft.slug.trim()
      ? slugCheck.value.free
      : null;
  return (
    <div className="flex flex-col gap-2" data-testid="publish-step-page">
      <StepHeading>{W.pageHeading}</StepHeading>
      <TextField
        label={W.titleLabel}
        value={draft.title}
        testId="publish-title"
        onChange={(title) => state.update({ title })}
      />
      <TextField
        label={W.slugLabel}
        value={draft.slug}
        testId="publish-slug"
        help={W.slugHelp(draft.slug.trim())}
        onChange={(slug) => state.update({ slug })}
      />
      <div className="flex flex-col items-start gap-1">
        <Button
          data-testid="publish-check-name"
          disabled={slugCheck.kind === 'asking' || state.token?.set !== true}
          onClick={() => void state.checkName()}
        >
          {W.checkName}
        </Button>
        <AskedLine asked={slugCheck} asking={W.checkingName} testId="publish-name-state" />
        {checked !== null && (
          <p
            role={checked ? 'status' : 'alert'}
            className={`text-sm ${checked ? '' : 'text-error'}`}
            data-testid="publish-name-answer"
          >
            {checked ? W.nameFree : W.nameTaken}
          </p>
        )}
      </div>
      <TextField
        label={W.summaryLabel}
        value={draft.summary}
        testId="publish-summary"
        help={W.summaryHelp}
        onChange={(summary) => state.update({ summary })}
      />
      <div className="grid gap-2 md:grid-cols-2">
        <div className="flex flex-col gap-1">
          <TextField
            label={W.descriptionLabel}
            value={draft.body}
            rows={10}
            testId="publish-description"
            help={W.descriptionHelp}
            onChange={(body) => state.update({ body })}
          />
          {state.source.drafts !== undefined && (
            <FillItIn
              value={draft.body}
              testId="publish-fill-description"
              draft={() => state.source.drafts?.description(draft.routes) ?? Promise.resolve('')}
              apply={(body) => state.update({ body })}
            />
          )}
        </div>
        <section
          aria-label={W.descriptionPreview}
          className="flex min-w-0 flex-col gap-1 rounded border border-border p-2 text-sm"
          data-testid="publish-description-view"
        >
          <span className="font-medium">{W.descriptionPreview}</span>
          {draft.body.trim() === '' ? (
            <p className="text-muted">{W.descriptionEmpty}</p>
          ) : (
            <Markdown source={draft.body} headingBase={4} />
          )}
          <span className="text-muted text-xs">{W.previewLimits}</span>
        </section>
      </div>
      <Categories state={state} />
      <Licence state={state} />
      <MoreOptions storageKey="publish-links" label={W.linksHeading}>
        {(['source', 'issues', 'wiki', 'discord'] as const).map((key) => (
          <TextField
            key={key}
            label={W.links[key]}
            value={draft.links[key]}
            testId={`publish-link-${key}`}
            onChange={(value) => state.update({ links: { ...draft.links, [key]: value } })}
          />
        ))}
      </MoreOptions>
    </div>
  );
}
