'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowUpRight, Check, RotateCcw, Search } from 'lucide-react';
import { defaults, type SiteSettings } from '@/lib/model';
import { copyFields, copyGroups, copyKeys, makeCopyReader, type CopyKey, type CopyOverrides } from '@/lib/site-copy';
import { Field, send } from './ui';

type EditorProps = {
  settings: SiteSettings;
  onRefresh: () => Promise<void>;
  notify: (message: string) => void;
};
type SettingName = Exclude<keyof SiteSettings, 'copy'>;
const settingsNames: SettingName[] = ['name', 'englishName', 'tagline', 'bio', 'contact', 'instagram', 'avatar', 'demo', 'theme', 'motion'];

export function changedSettings(saved: SiteSettings, draft: SiteSettings) {
  const patch: Record<string, unknown> = {};
  for (const name of settingsNames) {
    if (saved[name] !== draft[name]) patch[name] = draft[name];
  }
  const copy: Partial<Record<CopyKey, string | null>> = {};
  for (const key of copyKeys) {
    if (saved.copy?.[key] !== draft.copy?.[key]) copy[key] = draft.copy?.[key] ?? null;
  }
  if (Object.keys(copy).length) patch.copy = copy;
  return patch;
}

function CopyInput({ name, values, update }: {
  name: CopyKey; values: CopyOverrides; update: (key: CopyKey, value: string) => void;
}) {
  const field = copyFields[name];
  const value = values[name] ?? field.value;
  const variables: Record<string, string> = {name:'中文站名', englishName:'英文站名', year:'当前年份', title:'作品或相册名称'};
  const tokens = (field.value.match(/\{(\w+)\}/g) || []).map(token => token + ' ' + variables[token.slice(1, -1)]);
  const id = 'copy-' + name;
  const input = {
    id, value, required: !field.optional, maxLength: field.max,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update(name, event.target.value),
  };
  return <div className="copy-input">
    <div className="copy-input-label"><label htmlFor={id}>{field.label}</label>
      {values[name] !== undefined && <button type="button" className="copy-reset" aria-label={'恢复默认 · ' + field.label}
        onClick={() => update(name, field.value)}><RotateCcw size={13}/>恢复默认</button>}
    </div>
    {field.multiline ? <textarea {...input} rows={3}/> : <input {...input} type="text"/>}
    {(field.optional || tokens.length > 0) && <small>{[field.optional ? '可留空' : '', tokens.length ? '可用变量 ' + tokens.join('、') : ''].filter(Boolean).join(' · ')}</small>}
  </div>;
}

function useTextDraft({ settings, onRefresh, notify }: EditorProps) {
  const [saved, setSaved] = useState(settings);
  const [form, setForm] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const patch = changedSettings(saved, form);
  const dirty = Object.keys(patch).length > 0;
  useEffect(() => {
    if (!dirty) return;
    const confirmExit = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', confirmExit);
    return () => window.removeEventListener('beforeunload', confirmExit);
  }, [dirty]);
  function set(name: SettingName, value: string) {
    setStatus('');
    setForm(last => ({ ...last, [name]: value }));
  }
  function update(key: CopyKey, value: string) {
    setStatus('');
    setForm(last => {
      const copy = { ...last.copy };
      if (value === copyFields[key].value) delete copy[key];
      else copy[key] = value;
      return { ...last, copy };
    });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!dirty || busy) return;
    setBusy(true);
    try {
      const current = await send<SiteSettings>('admin/settings', 'PATCH', patch);
      setSaved(current);
      setForm(current);
      setStatus('已保存');
      await onRefresh();
    } catch (err) {
      const message = (err as Error).message;
      setStatus(message);
      notify(message);
    } finally {
      setBusy(false);
    }
  }
  return { form, set, update, busy, status, dirty, save };
}

function SaveBar({ busy, dirty, status, label }: { busy: boolean; dirty: boolean; status: string; label: string }) {
  return <div className="copy-save-bar">
    <span role="status">{status || (dirty ? '有未保存的修改' : '')}</span>
    <button type="submit" className="btn primary" disabled={busy || !dirty}><Check size={16}/>{busy ? '保存中…' : label}</button>
  </div>;
}

export function ProfileEditor(props: EditorProps) {
  const draft = useTextDraft(props);
  const { form, set, update } = draft;
  const [preview, setPreview] = useState(false);
  const text = makeCopyReader(form.copy, form);
  return <form className="settings-panel copy-editor" data-unsaved={draft.dirty || undefined} onSubmit={draft.save}>
    <div className="copy-section-head"><p>访客可从顶部导航的「{text('navAbout')}」进入此页。</p>
      <a className="text-link" href="/about" target="_blank" rel="noreferrer">打开公开介绍页 <ArrowUpRight size={15}/></a></div>
    <fieldset disabled={draft.busy}>
      <div className="settings-section profile-identity">
        <CopyInput name="aboutEyebrow" values={form.copy} update={update}/>
        <CopyInput name="aboutHeadline" values={form.copy} update={update}/>
        <Field label="关于你 · 介绍正文"><textarea rows={6} value={form.bio} maxLength={3000} onChange={e => set('bio', e.target.value)}/></Field>
        <Field label="头像图片链接（可选）"><input type="url" value={form.avatar} onChange={e => set('avatar', e.target.value)} placeholder="https://"/></Field>
        <div className="form-grid">
          <Field label="联系邮箱（可选）"><input type="email" value={form.contact} onChange={e => set('contact', e.target.value)}/></Field>
          <Field label="社交主页（可选）"><input type="url" value={form.instagram} onChange={e => set('instagram', e.target.value)} placeholder="https://"/></Field>
        </div>
        <details className="copy-more"><summary>介绍页按钮与导航名称</summary>
          {(['navAbout', 'aboutEmail', 'aboutSocial', 'aboutBrowse'] as const).map(key =>
            <CopyInput key={key} name={key} values={form.copy} update={update}/>)}
        </details>
      </div>
      <button type="button" className="btn small" aria-expanded={preview} onClick={() => setPreview(!preview)}>{preview ? '收起预览' : '预览个人介绍'}</button>
      {preview && <div className="profile-draft-preview">
        {text('aboutEyebrow') && <span className="eyebrow">{text('aboutEyebrow')}</span>}
        <h2>{text('aboutHeadline')}</h2>
        {form.avatar && <img src={form.avatar} alt="" width={64} height={64}/>}
        <p>{form.bio}</p>
        <div>{[form.contact && text('aboutEmail'), form.instagram && text('aboutSocial'), text('aboutBrowse')].filter(Boolean).join('　·　')}</div>
      </div>}
    </fieldset>
    <SaveBar {...draft} label="保存个人介绍"/>
  </form>;
}

const publicPages: Partial<Record<keyof typeof copyGroups, string>> = {
  home: '/', nav: '/', profile: '/about', albums: '/albums', index: '/index',
  viewer: '/index', access: '/login', recovery: '/login', demo: '/',
};

const identityFields = [
  {key: 'name', group: 'nav', label: '中文站名', max: 30},
  {key: 'englishName', group: 'nav', label: '英文站名', max: 50},
  {key: 'tagline', group: 'home', label: '首页短句', max: 200},
  {key: 'bio', group: 'profile', label: '个人介绍正文', max: 3000},
] as const;

export function TextEditor(props: EditorProps) {
  const draft = useTextDraft(props);
  const [group, setGroup] = useState<keyof typeof copyGroups>('home');
  const [query, setQuery] = useState('');
  const needle = query.trim().toLocaleLowerCase();
  const savedText = makeCopyReader(props.settings.copy, props.settings);
  function matches(fieldGroup: keyof typeof copyGroups, ...values: (string | undefined)[]) {
    if (!needle) return fieldGroup === group;
    return [...values, copyGroups[fieldGroup]].some(value => value?.toLocaleLowerCase().includes(needle));
  }
  const identityResults = identityFields.filter(field =>
    matches(field.group, field.label, defaults[field.key], props.settings[field.key], draft.form[field.key]));
  const results = copyKeys.filter(key => {
    const spec = copyFields[key];
    return matches(spec.group as keyof typeof copyGroups, spec.label, spec.value, savedText(key), draft.form.copy[key]);
  });
  return <form className="settings-panel copy-editor" data-unsaved={draft.dirty || undefined} onSubmit={draft.save}>
    <div className="copy-section-head"><p>按页面改文字，也可以搜网页上看到的原句。</p>
      {!needle && publicPages[group] && <a className="text-link" href={publicPages[group]} target="_blank" rel="noreferrer">打开公开页面 <ArrowUpRight size={15}/></a>}</div>
    <div className="copy-filter">
      <label className="field"><span>页面</span><select value={group} onChange={e => { setGroup(e.target.value as keyof typeof copyGroups); setQuery(''); }}>
        {Object.entries(copyGroups).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <div className="field"><label htmlFor="copy-search">搜索全部文案</label><div className="copy-search"><Search size={15}/><input id="copy-search" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="输入原句或字段名"/></div></div>
    </div>
    {!needle && group === 'profile' && <a className="text-link copy-context-link" href="/admin/profile" target="_blank" rel="noreferrer">编辑介绍正文、头像和联系方式 <ArrowUpRight size={14}/></a>}
    {!needle && group === 'demo' && <p className="copy-context-link">这里可以改演示照片的标题和描述。原作者署名随图片展示。</p>}
    <fieldset className="copy-fields" disabled={draft.busy}>
      {identityResults.map(({key, label, max}) => {
        const value = draft.form[key];
        const id = 'identity-' + key;
        const input = {id, value, maxLength: max, required: key === 'name' || key === 'englishName',
          onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => draft.set(key, event.target.value)};
        return <div className="copy-input" key={key}>
          <div className="copy-input-label"><label htmlFor={id}>{label}</label>
            {value !== defaults[key] && <button type="button" className="copy-reset" aria-label={'恢复默认 · ' + label}
              onClick={() => draft.set(key, defaults[key])}><RotateCcw size={13}/>恢复默认</button>}
          </div>
          {key === 'bio' ? <textarea {...input} rows={5}/> : <input {...input} type="text"/>}
          {key === 'tagline' && <small>留空时使用当期展览的简介。</small>}
          {key === 'bio' && <small>可留空</small>}
        </div>;
      })}
      {results.map(key => <CopyInput key={key} name={key} values={draft.form.copy} update={draft.update}/>)}
      {!results.length && !identityResults.length && <p className="muted">没有匹配的文字。你自己的作品、相册和展览标题，可在对应栏目中编辑。</p>}
    </fieldset>
    <SaveBar {...draft} label="保存网站文案"/>
  </form>;
}
