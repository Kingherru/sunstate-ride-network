// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

export interface GetDriverAccountOutput {
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  clock: string;
  home: {
    street: string;
    city: string;
    state: string;
    zip: string;
  };
  payroll: boolean;
  earnings: {
    id: string;
    date: string;
    completedAt: string;
    cents: number;
  }[];
}
export function getDriverAccount(): Promise<GetDriverAccountOutput> {
  return api.get<GetDriverAccountOutput>(`/api/public/driver/account`);
}

export interface GetDriverConversationInput {
  id: string;
}
export interface GetDriverConversationOutput {
  canSend: boolean;
  messages: {
    id: string;
    mine: boolean;
    body: string;
    createdAt: string;
  }[];
}
export function getDriverConversation(input: GetDriverConversationInput): Promise<GetDriverConversationOutput> {
  const { id, ...rest } = input;
  return api.get<GetDriverConversationOutput>(`/api/public/driver/messages/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ListDriverConversationsOutput {
  conversations: {
    id: string;
    lastMessage: string | null;
    lastAt: string | null;
    unread: number;
    canSend: boolean;
  }[];
}
export function listDriverConversations(): Promise<ListDriverConversationsOutput> {
  return api.get<ListDriverConversationsOutput>(`/api/public/driver/messages`);
}

export interface ListDriverScheduleOutput {
  today: string;
  weekStart: string;
  weekEnd: string;
  clock: string;
  payroll: boolean;
  legs: {
    id: string;
    tripId: string;
    legKey: string;
    date: string;
    start: string | null;
    end: string | null;
    status: string;
    completedAt: string | null;
    rider: string | null;
    pickup: {
      street: string | null;
      unit: string | null;
      city: string | null;
      state: string | null;
      zip: string | null;
      accessCode: string | null;
    };
    dropoff: {
      street: string | null;
      unit: string | null;
      city: string | null;
      state: string | null;
      zip: string | null;
      accessCode: string | null;
    };
    offerId: string | null;
    responseRequired: boolean;
    responseStatus: string | null;
    waitMinutes: number | null;
  }[];
}
export function listDriverSchedule(): Promise<ListDriverScheduleOutput> {
  return api.get<ListDriverScheduleOutput>(`/api/public/driver/schedule`);
}

export interface RespondToDriverLegInput {
  offerId: string;
  accept: boolean;
}
export interface RespondToDriverLegOutput {
  ok: boolean;
  status: string;
}
export function respondToDriverLeg(input: RespondToDriverLegInput): Promise<RespondToDriverLegOutput> {
  return api.post<RespondToDriverLegOutput>(`/api/public/driver/schedule`, input);
}

export interface SendDriverMessageInput {
  id: string;
  body: string;
  clientId: string;
}
export interface SendDriverMessageOutput {
  id: string;
}
export function sendDriverMessage(input: SendDriverMessageInput): Promise<SendDriverMessageOutput> {
  const { id, ...rest } = input;
  return api.post<SendDriverMessageOutput>(`/api/public/driver/messages/${encodeURIComponent(String(id))}`, rest);
}
