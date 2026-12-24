<script lang="ts">
  import { app, MAX_BINARY_BYTES } from '../lib/app.svelte';
  import { formatNumber, t } from '../lib/i18n/index.svelte';
  import { PAYLOAD_KINDS } from '../lib/payload';
  import { FORMS, type FieldDef } from '../lib/payload/forms';
  import UsageMeter from './UsageMeter.svelte';
  import ImageInput from './ImageInput.svelte';
  import GeoInput from './GeoInput.svelte';
  import TemplatePicker from './TemplatePicker.svelte';
  import { TEMPLATE_KINDS_EXCLUDED } from '../lib/storage/templates';

  /** Shown up front; the others sit behind "More". The selected kind is always shown. */
  const COMMON_KINDS = new Set(['url', 'text', 'wifi', 'vcard', 'email', 'tel']);
  let allKinds = $state(false);
  const shownKinds = $derived(allKinds ? PAYLOAD_KINDS : PAYLOAD_KINDS.filter((k) => COMMON_KINDS.has(k) || k === app.kind));

  const form = $derived(FORMS[app.kind]);
  const values = $derived(app.fields[app.kind]);
  const ungrouped = $derived(form.fields.filter((f) => !f.group));
  const groups = $derived([...new Set(form.fields.flatMap((f) => (f.group ? [f.group] : [])))]);
  let fileError = $state('');

  function str(key: string): string {
    const v = values[key];
    return typeof v === 'string' ? v : '';
  }

  function inputType(f: FieldDef): string {
    if (f.type === 'datetime') return values.allDay === true ? 'date' : 'datetime-local';
    return f.type;
  }

  function dateValue(key: string): string {
    const v = str(key);
    return values.allDay === true ? v.slice(0, 10) : v;
  }

  async function onFile(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    fileError = '';
    if (!file) return;
    if (file.size > MAX_BINARY_BYTES) {
      fileError = t('field.fileTooLarge', { max: formatNumber(MAX_BINARY_BYTES) });
      app.setField('file', null);
      return;
    }
    app.setField('file', new Uint8Array(await file.arrayBuffer()));
  }

  const fileBytes = $derived(values.file instanceof Uint8Array ? values.file.length : 0);
</script>

<section class="card stack" aria-labelledby="content-heading">
  <h2 id="content-heading">{t('section.content')}</h2>
  <div class="kinds" role="group" aria-label={t('section.content')}>
    {#each shownKinds as kind (kind)}
      <button
        type="button"
        aria-pressed={app.kind === kind}
        class={{ active: app.kind === kind }}
        onclick={() => (app.kind = kind)}>{t(`kind.${kind}`)}</button>
    {/each}
    <button type="button" class="more" aria-expanded={allKinds} onclick={() => (allKinds = !allKinds)}>
      {t(allKinds ? 'kind.less' : 'kind.more')}
    </button>
  </div>

  {#if app.kind === 'image'}<ImageInput />{/if}
  {#if app.kind === 'geo'}<GeoInput />{/if}

  <div class="grid2">
    {#each ungrouped as f (f.key)}
      {@render field(f)}
    {/each}
  </div>

  {#each groups as g (g)}
    {const fields = $derived(form.fields.filter((f) => f.group === g))}
    <details class="group" open={fields.some((f) => str(f.key) !== '')}>
      <summary>{t(`group.${g}`)}</summary>
      <div class="stack">
        <p class="muted">{t(`group.${g}.hint`)}</p>
        <div class="grid2">
          {#each fields as f (f.key)}
            {@render field(f)}
          {/each}
        </div>
        {#if g === 'utm' && app.payload.text && fields.some((f) => str(f.key).trim() !== '')}
          <p class="final">{t('group.utm.result')}<code>{app.payload.text}</code></p>
        {/if}
      </div>
    </details>
  {/each}

  {#snippet field(f: FieldDef)}
    {#if !f.showIf || f.showIf(values)}
      {#if f.type === 'checkbox'}
        <label class="check full">
          <input type="checkbox" checked={values[f.key] === true} onchange={(e) => app.setField(f.key, e.currentTarget.checked)} />
          {t(`field.${f.label}`)}
        </label>
      {:else if f.type === 'select'}
        <label class="field">
          <span>{t(`field.${f.label}`)}</span>
          <select value={str(f.key)} onchange={(e) => app.setField(f.key, e.currentTarget.value)}>
            {#each f.options ?? [] as o (o.value)}
              <option value={o.value}>{o.label.startsWith('option.') ? t(o.label) : o.label}</option>
            {/each}
          </select>
        </label>
      {:else if f.type === 'textarea'}
        <label class="field full">
          <span>{t(`field.${f.label}`)}</span>
          <textarea
            rows={f.rows ?? 3}
            placeholder={f.placeholder}
            value={str(f.key)}
            oninput={(e) => app.setField(f.key, e.currentTarget.value)}></textarea>
        </label>
      {:else if f.type === 'file'}
        <label class="field full">
          <span>{t(`field.${f.label}`)}</span>
          <input type="file" onchange={onFile} />
          {#if fileError}<span class="msg error" role="alert">{fileError}</span>
          {:else if fileBytes}<span class="muted">{t('field.fileSize', { size: formatNumber(fileBytes) })}</span>{/if}
        </label>
      {:else if f.type === 'datetime'}
        <label class="field">
          <span>{t(`field.${f.label}`)}</span>
          <input type={inputType(f)} value={dateValue(f.key)} oninput={(e) => app.setField(f.key, e.currentTarget.value)} />
        </label>
      {:else}
        <label class={['field', { full: f.type === 'url' || (f.type === 'text' && !f.group) }]}>
          <span>{t(`field.${f.label}`)}</span>
          <input
            type={f.type === 'number' ? 'text' : f.type}
            inputmode={f.type === 'number' ? 'decimal' : undefined}
            autocomplete="off"
            spellcheck="false"
            placeholder={f.placeholder}
            value={str(f.key)}
            oninput={(e) => app.setField(f.key, e.currentTarget.value)} />
        </label>
      {/if}
    {/if}
  {/snippet}

  {#if !TEMPLATE_KINDS_EXCLUDED.has(app.kind)}<TemplatePicker />{/if}

  <UsageMeter />

  {#each app.payload.errors as err (err)}
    <p class="msg error" role="alert">{t(err)}</p>
  {/each}
  {#each app.payload.warnings as w (w)}
    <p class="msg warn">{t(w)}</p>
  {/each}
</section>

<style>
  .kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .kinds button {
    border: 1px solid var(--border);
    background: var(--surface);
    border-radius: 999px;
    padding: 4px 12px;
    min-height: 32px;
    cursor: pointer;
    font-size: 13px;
  }
  .kinds button.more {
    border-style: dashed;
    color: var(--text-2);
  }
  .kinds button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-text);
    font-weight: 600;
  }
  @media (pointer: coarse) {
    .kinds {
      gap: 8px;
    }
    .kinds button {
      min-height: 44px;
      padding-inline: 14px;
    }
    .group summary {
      padding-block: 8px;
    }
  }
  .full {
    grid-column: 1 / -1;
  }
  .group {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 12px;
  }
  .group summary {
    cursor: pointer;
    font-weight: 600;
    font-size: 13px;
  }
  .group[open] summary {
    margin-bottom: 8px;
  }
  .final {
    font-size: 12px;
    word-break: break-all;
  }
  .final code {
    font-family: inherit;
  }
  p {
    margin: 0;
  }
</style>
