import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { apiErrorMessage, contentApi } from '../../lib/api';

type BulkPost = {
  fileName: string;
  title: string;
  excerpt: string;
  content: string;
};

function parseFrontmatter(raw: string) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { attrs: {} as Record<string, string>, body: raw };
  const attrs: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const index = line.indexOf(':');
    if (index === -1) continue;
    const key = line.slice(0, index).trim().toLowerCase();
    const value = line.slice(index + 1).trim().replace(/^["']|["']$/g, '');
    if (key) attrs[key] = value;
  }
  return { attrs, body: raw.slice(match[0].length) };
}

function plainText(markdown: string) {
  return markdown
    .replace(/^#+\s+.*$/gm, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_>#~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function parseFile(file: File): Promise<BulkPost> {
  const raw = await file.text();
  const { attrs, body } = parseFrontmatter(raw);
  const headingMatch = body.match(/^#\s+(.+)$/m);
  const fallbackTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  const title = (attrs.title || headingMatch?.[1] || fallbackTitle || 'Başlıksız yazı').trim();
  const content = headingMatch ? body.replace(/^#\s+.+$/m, '').trimStart() : body.trim();
  const excerpt = (attrs.excerpt || plainText(content)).slice(0, 200);
  return { fileName: file.name, title, excerpt, content };
}

export default function PanelBlogBulkPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [posts, setPosts] = useState<BulkPost[]>([]);
  const [tags, setTags] = useState('');
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED'>('DRAFT');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    try {
      const parsed = await Promise.all(Array.from(fileList).slice(0, 50).map(parseFile));
      setPosts((current) => [...current, ...parsed].slice(0, 50));
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : 'Dosyalar okunamadı.');
    }
  };

  const removePost = (index: number) => {
    setPosts((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleUpload = async () => {
    setError('');
    if (posts.length === 0) {
      setError('Önce en az bir markdown dosyası seçin.');
      return;
    }
    setSaving(true);
    try {
      await contentApi.blogBulkCreate(
        posts.map((post) => ({
          title: post.title,
          excerpt: post.excerpt || null,
          content: post.content,
          status,
          tags,
        }))
      );
      await queryClient.invalidateQueries({ queryKey: ['panel-blog'] });
      navigate('/panel/blog');
    } catch (uploadError) {
      setError(apiErrorMessage(uploadError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/panel/blog" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> Blog yazılarına dön
      </Link>

      <div className="mt-4">
        <h1 className="text-3xl font-bold">Toplu Blog Yükle</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Birden fazla Markdown dosyasını tek seferde taslak veya yayında olarak ekleyin.
        </p>
      </div>

      <div className="mt-6 rounded-2xl glass p-6">
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-10 text-center transition hover:border-primary/60 hover:bg-primary/5">
          <Upload className="h-7 w-7 text-primary" />
          <span className="mt-3 text-sm font-semibold">Markdown dosyalarını seçin</span>
          <span className="mt-1 text-xs text-muted-foreground">
            .md, .markdown veya .txt · aynı anda en fazla 50 dosya
          </span>
          <input
            type="file"
            multiple
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            className="hidden"
            onChange={(event) => {
              void handleFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </label>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Etiketler</span>
            <input
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="implant, estetik, bakım"
              className="field"
            />
            <span className="mt-1 block text-xs text-muted-foreground">Virgülle ayırın. Tüm yazılara uygulanır.</span>
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Durum</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as 'DRAFT' | 'PUBLISHED')}
              className="field"
            >
              <option value="DRAFT">Taslak</option>
              <option value="PUBLISHED">Yayında</option>
            </select>
            <span className="mt-1 block text-xs text-muted-foreground">
              Başlık, dosya adından veya ilk “# Başlık” satırından alınır.
            </span>
          </label>
        </div>

        {posts.length > 0 ? (
          <div className="mt-6 space-y-2">
            <div className="text-sm font-semibold">{posts.length} yazı hazır</div>
            {posts.map((post, index) => (
              <div key={`${post.fileName}-${index}`} className="flex items-start gap-3 rounded-xl border border-border p-3">
                <FileText className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{post.title}</div>
                  <div className="truncate text-xs text-muted-foreground">{post.fileName}</div>
                  {post.excerpt ? (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{post.excerpt}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => removePost(index)}
                  className="rounded-lg border border-border p-2 text-muted-foreground transition hover:border-destructive/50 hover:text-destructive"
                  title="Listeden çıkar"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Henüz dosya seçilmedi. Dosyaları seçtiğinizde başlıkları burada listelenir.
          </p>
        )}

        {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={handleUpload}
            disabled={saving || posts.length === 0}
            className="btn-primary !py-2.5 text-xs"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {saving ? 'Yükleniyor…' : `${posts.length || ''} Yazıyı Yükle`}
          </button>
          <Link to="/panel/blog" className="btn-secondary !py-2.5 text-xs">
            Vazgeç
          </Link>
        </div>
      </div>
    </div>
  );
}
