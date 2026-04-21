import React, { useEffect, useMemo, useState } from "react";
import { Inbox, Loader2, Mail, RefreshCcw, UserRound } from "lucide-react";
import Sidebar from "./Sidebar";
import { fetchAdminConversations, fetchConversationMessages } from "../message/chatService";
import { formatMessageTime, formatConversationTime, resolveConversationUserIdFromMessage } from "../message/chatUtils";

const CONTACT_TAG = "[CONTACT]";

const isContactMessage = (message = {}) =>
  String(message.message || "").includes(CONTACT_TAG) ||
  String(message.messageType || "").toLowerCase() === "contact_inquiry";

const formatContactPreview = (message = "") =>
  String(message || "").replace(CONTACT_TAG, "").replace(/\s+/g, " ").trim();

function ContactInbox() {
  const [conversations, setConversations] = useState([]);
  const [selectedConversationId, setSelectedConversationId] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [messages, setMessages] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState("");

  const loadConversations = async () => {
    try {
      setLoadingList(true);
      const allConversations = await fetchAdminConversations();
      const conversationChecks = await Promise.all(
        allConversations.map(async (conversation) => {
          const conversationId =
            conversation.conversationId || conversation.chatId || "";
          const userId = conversation.user?._id || "";

          try {
            const threadMessages = await fetchConversationMessages({
              conversationId,
              userId,
            });

            return {
              conversation,
              isContactThread:
                threadMessages.some((message) => isContactMessage(message)) ||
                isContactMessage({ message: conversation.lastMessage }),
            };
          } catch (error) {
            return {
              conversation,
              isContactThread: isContactMessage({ message: conversation.lastMessage }),
            };
          }
        }),
      );

      const contactConversations = conversationChecks
        .filter((entry) => entry.isContactThread)
        .map((entry) => entry.conversation);

      setConversations(contactConversations);

      if (contactConversations.length > 0) {
        const firstConversation = contactConversations[0];
        setSelectedConversationId(
          firstConversation.conversationId || firstConversation.chatId || "",
        );
        setSelectedUserId(firstConversation.user?._id || "");
      } else {
        setSelectedConversationId("");
        setSelectedUserId("");
      }

      setError("");
    } catch (loadError) {
      setError(
        loadError.response?.data?.message ||
          "Unable to load contact inbox right now.",
      );
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    const loadMessages = async () => {
      if (!selectedUserId && !selectedConversationId) {
        setMessages([]);
        return;
      }

      try {
        setLoadingMessages(true);
        const allMessages = await fetchConversationMessages({
          conversationId: selectedConversationId,
          userId: selectedUserId,
        });

        setMessages(allMessages.filter((message) => isContactMessage(message)));
      } catch (loadError) {
        setError(
          loadError.response?.data?.message ||
            "Unable to load contact messages for this user.",
        );
      } finally {
        setLoadingMessages(false);
      }
    };

    loadMessages();
  }, [selectedConversationId, selectedUserId]);

  const selectedConversation = useMemo(
    () =>
      conversations.find(
        (conversation) =>
          String(conversation.user?._id || "") === String(selectedUserId),
      ) || null,
    [conversations, selectedUserId],
  );

  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar />
      <main className="flex min-w-0 flex-1 bg-slate-100">
        <section className="flex w-full max-w-sm flex-col border-r border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-semibold text-slate-900">Contact Inbox</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Messages submitted from the Contact Us page.
                </p>
              </div>
              <button
                type="button"
                onClick={loadConversations}
                className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
              >
                <RefreshCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {loadingList ? (
            <div className="flex items-center gap-2 p-5 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading inbox...
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center text-slate-500">
              <Inbox className="mb-3 h-10 w-10 text-slate-300" />
              <p className="text-sm font-medium">No contact messages yet</p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              {conversations.map((conversation) => {
                const isSelected =
                  String(conversation.user?._id || "") === String(selectedUserId);

                return (
                  <button
                    type="button"
                    key={conversation._key}
                    onClick={() => {
                      setSelectedUserId(conversation.user?._id || "");
                      setSelectedConversationId(
                        conversation.conversationId || conversation.chatId || "",
                      );
                    }}
                    className={`flex w-full items-start gap-3 border-b border-slate-100 px-4 py-4 text-left transition ${
                      isSelected ? "bg-amber-50" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-white">
                      {(conversation.user?.name || "U").slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="truncate font-semibold text-slate-900">
                          {conversation.user?.name || "Unknown User"}
                        </p>
                        <span className="text-xs text-slate-400">
                          {formatConversationTime(conversation.lastMessageAt)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm text-slate-500">
                        {formatContactPreview(conversation.lastMessage)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="flex min-w-0 flex-1 flex-col bg-slate-50">
          <div className="border-b border-slate-200 bg-white px-6 py-5">
            <h2 className="font-semibold text-slate-900">
              {selectedConversation?.user?.name || "Select a contact thread"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Separate admin panel for Contact Us submissions
            </p>
          </div>

          {error && (
            <div className="m-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-6 py-6">
            {loadingMessages ? (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading contact messages...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                No contact messages in this thread.
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((message) => {
                  const conversationUserId = resolveConversationUserIdFromMessage(message);
                  const isFromUser =
                    String(conversationUserId || "") === String(selectedUserId || "");

                  return (
                    <div
                      key={message._key}
                      className={`flex ${isFromUser ? "justify-start" : "justify-end"}`}
                    >
                      <div
                        className={`max-w-2xl rounded-3xl px-5 py-4 shadow-sm ${
                          isFromUser
                            ? "bg-white text-slate-900"
                            : "bg-slate-900 text-white"
                        }`}
                      >
                        <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.2em] opacity-70">
                          {isFromUser ? <UserRound className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
                          {isFromUser ? "Customer" : "Admin"}
                        </div>
                        <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-6">
                          {formatContactPreview(message.message)}
                        </pre>
                        <p className="mt-3 text-[11px] opacity-70">
                          {formatMessageTime(message.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default ContactInbox;
