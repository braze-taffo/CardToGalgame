import React, { useState } from 'react';
import { Heart, MessageCircle, Send, X } from 'lucide-react';
import type { AssetResolver } from '../assets/asset-resolver';
import type { GameConfig, GameState } from '../types/game';

interface Props {
  config: GameConfig;
  state: GameState;
  resolver: AssetResolver;
  isBusy: boolean;
  onSendSms: (charId: string, text: string) => void;
  onClose: () => void;
}

export const PhonePanel: React.FC<Props> = ({
  config,
  state,
  resolver,
  isBusy,
  onSendSms,
  onClose,
}) => {
  const [tab, setTab] = useState<'sms' | 'social'>('sms');
  const [activeCharId, setActiveCharId] = useState(config.characters[0]?.id || '');
  const [draft, setDraft] = useState('');

  const threads = state.moduleData.smsThreads || {};
  const activeMsgs = threads[activeCharId] || [];
  const activeChar = config.characters.find((c) => c.id === activeCharId);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const t = draft.trim();
    if (!t || !activeCharId || isBusy) return;
    setDraft('');
    onSendSms(activeCharId, t);
  };

  return (
    <div
      className="fixed top-4 right-4 bottom-4 w-[360px] max-w-[92vw] z-45 rounded-3xl flex flex-col overflow-hidden backdrop-blur-md ctg-anim-fade"
      style={{
        background: 'rgba(255, 255, 255, 0.94)',
        border: '1.5px solid var(--ctg-border)',
        boxShadow: 'var(--ctg-shadow)',
      }}
    >
      <div
        className="flex items-center justify-between px-5 py-3.5 border-b"
        style={{ borderColor: 'var(--ctg-border-soft)' }}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('sms')}
            className="px-3 py-1 rounded-full text-xs font-medium cursor-pointer"
            style={{
              background: tab === 'sms' ? 'var(--ctg-accent)' : 'transparent',
              color: tab === 'sms' ? '#fff' : 'var(--ctg-text-muted)',
            }}
          >
            私聊消息
          </button>
          <button
            type="button"
            onClick={() => setTab('social')}
            className="px-3 py-1 rounded-full text-xs font-medium cursor-pointer"
            style={{
              background: tab === 'social' ? 'var(--ctg-accent)' : 'transparent',
              color: tab === 'social' ? '#fff' : 'var(--ctg-text-muted)',
            }}
          >
            校园/社交动态
          </button>
        </div>
        <button type="button" onClick={onClose} className="p-1 rounded-full hover:bg-slate-100 cursor-pointer">
          <X className="w-4 h-4" style={{ color: 'var(--ctg-text-muted)' }} />
        </button>
      </div>

      {tab === 'sms' ? (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Contact strip */}
          <div
            className="flex items-center gap-2 px-4 py-2.5 border-b overflow-x-auto"
            style={{ borderColor: 'var(--ctg-border-soft)' }}
          >
            {config.characters.map((ch) => {
              const av = resolver.getAvatar(ch.id);
              const selected = ch.id === activeCharId;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveCharId(ch.id)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-full text-xs shrink-0 cursor-pointer"
                  style={{
                    background: selected ? 'var(--ctg-accent-soft)' : 'var(--ctg-surface-soft)',
                    border: `1px solid ${selected ? 'var(--ctg-border)' : 'transparent'}`,
                  }}
                >
                  {av && <img src={av} alt={ch.name} className="w-6 h-6 rounded-full object-cover object-top" />}
                  <span>{ch.name}</span>
                </button>
              );
            })}
          </div>

          {/* Message bubbles */}
          <div className="flex-1 overflow-y-auto ctg-scrollbar p-4 flex flex-col gap-2.5">
            {activeMsgs.length === 0 && (
              <p className="text-xs text-center py-8" style={{ color: 'var(--ctg-text-muted)' }}>
                发一条消息给 {activeChar?.name || '角色'} 吧~
              </p>
            )}
            {activeMsgs.map((m, i) => (
              <div
                key={i}
                className={`flex flex-col ${m.sender === 'player' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className="max-w-[82%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed"
                  style={{
                    background: m.sender === 'player' ? 'var(--ctg-accent)' : 'var(--ctg-surface-soft)',
                    color: m.sender === 'player' ? '#fff' : 'var(--ctg-text)',
                    border: m.sender === 'player' ? 'none' : '1px solid var(--ctg-border-soft)',
                  }}
                >
                  {m.text}
                </div>
                <span className="text-[10px] mt-0.5 px-1" style={{ color: 'var(--ctg-text-muted)' }}>
                  {m.time}
                </span>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSend}
            className="p-3 border-t flex items-center gap-2"
            style={{ borderColor: 'var(--ctg-border-soft)' }}
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={isBusy}
              placeholder={`给 ${activeChar?.name || '对方'} 发消息…`}
              className="flex-1 px-3.5 py-2 rounded-full text-xs outline-none"
              style={{
                background: 'var(--ctg-surface-soft)',
                border: '1px solid var(--ctg-border-soft)',
              }}
            />
            <button
              type="submit"
              disabled={isBusy || !draft.trim()}
              className="w-8 h-8 rounded-full flex items-center justify-center text-white cursor-pointer disabled:opacity-40"
              style={{ background: 'var(--ctg-accent)' }}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto ctg-scrollbar p-4 flex flex-col gap-3">
          {state.moduleData.socialPosts.length === 0 ? (
            <p className="text-xs text-center py-8" style={{ color: 'var(--ctg-text-muted)' }}>
              暂时还没有新的动态。
            </p>
          ) : (
            state.moduleData.socialPosts.map((post) => {
              const ch = config.characters.find((c) => c.id === post.char_id);
              const av = resolver.getAvatar(post.char_id);
              return (
                <div
                  key={post.id}
                  className="rounded-2xl p-3.5"
                  style={{
                    background: 'var(--ctg-surface-soft)',
                    border: '1px solid var(--ctg-border-soft)',
                  }}
                >
                  <div className="flex items-center gap-2.5 mb-2">
                    {av && <img src={av} alt={ch?.name} className="w-8 h-8 rounded-full object-cover object-top" />}
                    <div>
                      <div className="text-xs font-semibold">{ch?.name || post.char_id}</div>
                      <div className="text-[10px]" style={{ color: 'var(--ctg-text-muted)' }}>
                        {post.time}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed mb-2">{post.text}</p>
                  <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--ctg-text-muted)' }}>
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-3 h-3 text-rose-400" /> {post.likes}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-3 h-3" /> {post.comments.length}
                    </span>
                  </div>
                  {post.comments.length > 0 && (
                    <div className="mt-2 pt-2 border-t flex flex-col gap-1" style={{ borderColor: 'var(--ctg-border-soft)' }}>
                      {post.comments.map((cm, idx) => {
                        const cChar = config.characters.find((c) => c.id === cm.char_id);
                        return (
                          <div key={idx} className="text-[11px]">
                            <span className="font-semibold" style={{ color: 'var(--ctg-accent-text)' }}>
                              {cChar?.name || cm.char_id}：
                            </span>
                            <span>{cm.text}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
