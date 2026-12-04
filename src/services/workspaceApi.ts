import type {
  DivisionId,
  LiveDraftActivity,
  LiveSessionMessage,
  ReminderConfig,
  StandupEntry,
  TaskPriority,
  TaskStatus,
  WorkspaceState,
} from '../types/standup';

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const workspaceApi = {
  fetchWorkspace: () => jsonRequest<WorkspaceState>('/api/workspace'),

  saveStandup: (payload: {
    memberId: string;
    divisionId: DivisionId;
    date: string;
    plans: string[];
    completed: string[];
    blockers: string[];
    mood: StandupEntry['mood'];
    source?: StandupEntry['source'];
  }) =>
    jsonRequest<{ entry: StandupEntry; workspace: WorkspaceState }>('/api/standups', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  carryOverTask: (taskId: string, date: string) =>
    jsonRequest<{ workspace: WorkspaceState }>('/api/standups/carry-over', {
      method: 'POST',
      body: JSON.stringify({ taskId, date }),
    }),

  createTask: (payload: {
    title: string;
    project: string;
    divisionId: DivisionId;
    assigneeId: string;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: string;
    notes: string;
    googleTaskId?: string;
    googleTaskListId?: string;
  }) =>
    jsonRequest<{ workspace: WorkspaceState }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTask: (
    id: string,
    payload: Partial<{
      title: string;
      project: string;
      assigneeId: string;
      status: TaskStatus;
      priority: TaskPriority;
      dueDate: string;
      notes: string;
      googleTaskId: string;
      googleTaskListId: string;
    }>
  ) =>
    jsonRequest<{ workspace: WorkspaceState }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteTask: (id: string) =>
    jsonRequest<{ workspace: WorkspaceState }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  addMember: (payload: {
    name: string;
    role: string;
    email: string;
    timezone: string;
    divisionId: DivisionId;
  }) =>
    jsonRequest<{ workspace: WorkspaceState }>('/api/members', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveReminderConfig: (divisionId: DivisionId, payload: Partial<ReminderConfig>) =>
    jsonRequest<{ workspace: WorkspaceState }>(
      `/api/reminders/${encodeURIComponent(divisionId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  sendReminderNow: (
    divisionId: DivisionId,
    payload: { recipientNames: string[]; message: string }
  ) =>
    jsonRequest<{ workspace: WorkspaceState; deliveryStatus: 'logged_only' }>(
      `/api/reminders/${encodeURIComponent(divisionId)}/send`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  saveMeetSpace: (payload: {
    name: string;
    meetingUri: string;
    meetingCode: string;
    divisionId: DivisionId;
    title: string;
  }) =>
    jsonRequest<{ workspace: WorkspaceState }>('/api/meet-spaces', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  postLiveMessage: (payload: {
    speakerId: string;
    speakerName: string;
    role: LiveSessionMessage['role'];
    text: string;
  }) =>
    jsonRequest<{ workspace: WorkspaceState }>('/api/live/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addLiveDraft: (payload: {
    memberId: string;
    category: LiveDraftActivity['category'];
    text: string;
    source?: LiveDraftActivity['source'];
  }) =>
    jsonRequest<{ workspace: WorkspaceState }>('/api/live/drafts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLiveDraft: (id: string, payload: Partial<Pick<LiveDraftActivity, 'selected' | 'text'>>) =>
    jsonRequest<{ workspace: WorkspaceState }>(
      `/api/live/drafts/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  publishLiveDrafts: (divisionId: DivisionId, date: string) =>
    jsonRequest<{ publishedCount: number; workspace: WorkspaceState }>('/api/live/publish', {
      method: 'POST',
      body: JSON.stringify({ divisionId, date }),
    }),

  // Gemini AI endpoints
  sendChat: (payload: {
    history: Array<{ role: 'user' | 'model'; text: string }>;
    message: string;
    rolePersona: string;
    model: string;
    highThinking: boolean;
    divisionId: DivisionId;
  }) =>
    jsonRequest<{ reply: string; model: string; thinkingUsed: boolean }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runVelocityAnalysis: (divisionId: DivisionId, date: string) =>
    jsonRequest<{
      analysis: string;
      model: string;
      thinkingLevel: string;
      generatedAt: string;
    }>('/api/ai/velocity-analysis', {
      method: 'POST',
      body: JSON.stringify({ divisionId, date }),
    }),

  extractStandupDrafts: (divisionId: DivisionId, transcript?: string) =>
    jsonRequest<{ extracted: LiveDraftActivity[]; workspace: WorkspaceState }>(
      '/api/ai/extract-standup',
      {
        method: 'POST',
        body: JSON.stringify({ divisionId, transcript }),
      }
    ),

  transcribeAudioFile: (audioBase64: string, mimeType: string) =>
    jsonRequest<{ transcript: string; model: string }>('/api/ai/transcribe', {
      method: 'POST',
      body: JSON.stringify({ audioBase64, mimeType }),
    }),
};
