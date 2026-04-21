import api from "./api";
import { tryApiRequests } from "./apiFallback";
import { getStoredUser } from "./auth";
import {
  fetchAdminConversations,
  fetchConversationMessages,
  fetchUserConversationMessages,
  sendAdminChatMessage,
  sendChatMessage,
} from "../message/chatService";

export const BID_CHECKOUT_STORAGE_KEY = "bidCheckoutContext";
export const BID_STORAGE_EVENT = "bids:updated";
const LOCAL_BIDS_STORAGE_KEY = "localBidRecords";
const BID_BACKEND_STATUS_KEY = "bidBackendStatus";
const BID_MESSAGE_TAG = "[BID]";

const BID_STATUS_ALIASES = {
  approve: "accepted",
  approved: "accepted",
  accept: "accepted",
  accepted: "accepted",
  request: "pending",
  requested: "pending",
  awaiting: "pending",
  awaiting_review: "pending",
  under_review: "pending",
  pending: "pending",
  review: "pending",
  reject: "rejected",
  rejected: "rejected",
  decline: "rejected",
  declined: "rejected",
};

const getResponsePayload = (response) =>
  response?.data?.data ||
  response?.data?.bid ||
  response?.data?.bids ||
  response?.data ||
  null;

const getArrayFromPayload = (payload) => {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (!payload || typeof payload !== "object") {
    return [];
  }

  const arrayKeys = [
    "bids",
    "data",
    "items",
    "results",
    "rows",
    "docs",
    "records",
    "entries",
  ];

  for (const key of arrayKeys) {
    if (Array.isArray(payload[key])) {
      return payload[key];
    }
  }

  return [];
};

const parseAmount = (value) => {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === "object") {
    if (value.$numberDecimal) {
      return parseFloat(value.$numberDecimal) || 0;
    }

    if (value.amount !== undefined) {
      return parseAmount(value.amount);
    }
  }

  const parsed = parseFloat(String(value).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

const emitBidUpdate = () => {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(new Event(BID_STORAGE_EVENT));
};

const readLocalBids = () => {
  try {
    const rawValue = localStorage.getItem(LOCAL_BIDS_STORAGE_KEY);
    const parsedValue = rawValue ? JSON.parse(rawValue) : [];
    return Array.isArray(parsedValue) ? parsedValue : [];
  } catch (_error) {
    return [];
  }
};

const writeLocalBids = (bids) => {
  localStorage.setItem(LOCAL_BIDS_STORAGE_KEY, JSON.stringify(bids));
  emitBidUpdate();
};

const readBidBackendStatus = () => {
  try {
    const rawValue = localStorage.getItem(BID_BACKEND_STATUS_KEY);
    const parsedValue = rawValue ? JSON.parse(rawValue) : {};
    return parsedValue && typeof parsedValue === "object" ? parsedValue : {};
  } catch (_error) {
    return {};
  }
};

const writeBidBackendStatus = (status) => {
  localStorage.setItem(BID_BACKEND_STATUS_KEY, JSON.stringify(status));
  emitBidUpdate();
};

const markBackendUnavailable = (scope) => {
  const currentStatus = readBidBackendStatus();
  writeBidBackendStatus({
    ...currentStatus,
    [scope]: false,
  });
};

const markBackendAvailable = (scope) => {
  const currentStatus = readBidBackendStatus();
  writeBidBackendStatus({
    ...currentStatus,
    [scope]: true,
  });
};

const resetBackendAvailability = (scope) => {
  const currentStatus = readBidBackendStatus();
  if (!(scope in currentStatus)) {
    return;
  }

  const nextStatus = { ...currentStatus };
  delete nextStatus[scope];
  writeBidBackendStatus(nextStatus);
};

const isBackendMarkedUnavailable = (scope) =>
  readBidBackendStatus()[scope] === false;

const isBidMessage = (message = {}) =>
  String(message.message || "").includes(BID_MESSAGE_TAG) ||
  String(message.messageType || "").toLowerCase() === "bid_request";

const parseTaggedLine = (message, label) => {
  const pattern = new RegExp(`${label}:\\s*(.+)`, "i");
  const match = String(message || "").match(pattern);
  return match?.[1]?.trim() || "";
};

const buildAdminBidMessage = ({
  listingId,
  mode,
  bidAmount,
  listedPrice,
  vehicleTitle,
  userName,
  userEmail,
}) =>
  `${BID_MESSAGE_TAG}
Listing ID: ${listingId}
Mode: ${String(mode || "buy").toLowerCase()}
Vehicle: ${vehicleTitle || "Vehicle listing"}
Listed Price: ${Number(listedPrice || 0)}
Bid Amount: ${Number(bidAmount || 0)}
Bidder Name: ${userName || "User"}
Bidder Email: ${userEmail || "NA"}`;

const buildBidDecisionMessage = ({
  listingId,
  mode,
  status,
  approvedPrice,
  bidAmount,
  vehicleTitle,
  adminNote,
}) =>
  `${BID_MESSAGE_TAG}
Listing ID: ${listingId}
Mode: ${String(mode || "buy").toLowerCase()}
Vehicle: ${vehicleTitle || "Vehicle listing"}
Status: ${normalizeBidStatus(status)}
Bid Amount: ${Number(bidAmount || 0)}
Approved Price: ${Number(approvedPrice || 0)}
Admin Note: ${adminNote || ""}`;

const getCurrentUserId = () => {
  const storedUser = getStoredUser();
  return String(
    storedUser?.id ||
      storedUser?._id ||
      storedUser?.user_id ||
      localStorage.getItem("id") ||
      localStorage.getItem("user_id") ||
      "",
  );
};

const buildLocalBidRecord = ({ listingId, mode, bidAmount }) => {
  const storedUser = getStoredUser() || {};
  const localBids = readLocalBids();
  const normalizedMode = String(mode || "buy").toLowerCase();
  const currentUserId = getCurrentUserId();
  const existingBidIndex = localBids.findIndex(
    (bid) =>
      String(
        bid.user_id ||
          bid.userId ||
          bid.user?.id ||
          bid.user?._id ||
          bid.user?.user_id ||
          "",
      ) === currentUserId &&
      String(getListingIdFromBid(bid)) === String(listingId) &&
      String(bid.mode || "").toLowerCase() === normalizedMode,
  );

  const nextBid = {
    ...(existingBidIndex >= 0 ? localBids[existingBidIndex] : {}),
    _id:
      existingBidIndex >= 0
        ? localBids[existingBidIndex]._id || localBids[existingBidIndex].id
        : `local-bid-${Date.now()}`,
    id:
      existingBidIndex >= 0
        ? localBids[existingBidIndex].id || localBids[existingBidIndex]._id
        : `local-bid-${Date.now()}`,
    listing_id: String(listingId),
    listingId: String(listingId),
    user_id: currentUserId,
    userId: currentUserId,
    user: {
      id: currentUserId,
      user_id: currentUserId,
      _id: currentUserId,
      name: storedUser?.name || localStorage.getItem("name") || "User",
      email: storedUser?.email || localStorage.getItem("email") || "NA",
    },
    bidAmount: Number(bidAmount),
    bid_amount: Number(bidAmount),
    amount: Number(bidAmount),
    approvedPrice:
      existingBidIndex >= 0
        ? localBids[existingBidIndex].approvedPrice || localBids[existingBidIndex].bidAmount
        : Number(bidAmount),
    status: "pending",
    mode: normalizedMode,
    createdAt:
      existingBidIndex >= 0
        ? localBids[existingBidIndex].createdAt || new Date().toISOString()
        : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    source: "local",
  };

  if (existingBidIndex >= 0) {
    localBids[existingBidIndex] = nextBid;
  } else {
    localBids.unshift(nextBid);
  }

  writeLocalBids(localBids);
  return nextBid;
};

const syncBidToLocalStore = (bidRecord = {}) => {
  const normalizedBid = normalizeBid(bidRecord);

  if (!normalizedBid?.listingId) {
    return null;
  }

  const localBids = readLocalBids();
  const currentUserId = getCurrentUserId();
  const normalizedUserId = String(
    normalizedBid.userId ||
      normalizedBid.user_id ||
      normalizedBid.user?.id ||
      normalizedBid.user?._id ||
      normalizedBid.user?.user_id ||
      currentUserId ||
      "",
  );

  const existingBidIndex = localBids.findIndex((bid) => {
    const storedUserId = String(
      bid.user_id ||
        bid.userId ||
        bid.user?.id ||
        bid.user?._id ||
        bid.user?.user_id ||
        "",
    );

    return (
      String(getListingIdFromBid(bid)) === String(normalizedBid.listingId) &&
      String(bid.mode || "").toLowerCase() === String(normalizedBid.mode || "").toLowerCase() &&
      storedUserId === normalizedUserId
    );
  });

  const nextBid = {
    ...(existingBidIndex >= 0 ? localBids[existingBidIndex] : {}),
    ...normalizedBid,
    _id: normalizedBid.id || normalizedBid._id || `local-bid-${Date.now()}`,
    id: normalizedBid.id || normalizedBid._id || `local-bid-${Date.now()}`,
    listing_id: normalizedBid.listingId,
    listingId: normalizedBid.listingId,
    user_id: normalizedUserId,
    userId: normalizedUserId,
    user: {
      ...(existingBidIndex >= 0 ? localBids[existingBidIndex].user || {} : {}),
      ...(normalizedBid.user || {}),
      id: normalizedUserId,
      user_id: normalizedUserId,
      _id: normalizedUserId,
      name:
        normalizedBid.userName ||
        normalizedBid.user?.name ||
        localBids[existingBidIndex]?.user?.name ||
        "User",
      email:
        normalizedBid.userEmail ||
        normalizedBid.user?.email ||
        localBids[existingBidIndex]?.user?.email ||
        "NA",
    },
    status: normalizedBid.status || "pending",
    bidAmount: Number(normalizedBid.bidAmount || 0),
    bid_amount: Number(normalizedBid.bidAmount || 0),
    approvedPrice: Number(
      normalizedBid.approvedPrice || normalizedBid.bidAmount || 0,
    ),
    adminNote: normalizedBid.adminNote || "",
    admin_note: normalizedBid.adminNote || "",
    createdAt:
      normalizedBid.createdAt ||
      (existingBidIndex >= 0 ? localBids[existingBidIndex].createdAt : new Date().toISOString()),
    updatedAt: normalizedBid.updatedAt || new Date().toISOString(),
  };

  if (existingBidIndex >= 0) {
    localBids[existingBidIndex] = nextBid;
  } else {
    localBids.unshift(nextBid);
  }

  writeLocalBids(localBids);
  return nextBid;
};

const updateLocalBidRecord = (bidId, updates = {}) => {
  const localBids = readLocalBids();
  const nextBids = localBids.map((bid) =>
    String(bid._id || bid.id || bid.bid_id || "") === String(bidId)
      ? {
          ...bid,
          ...updates,
          updatedAt: new Date().toISOString(),
        }
      : bid,
  );

  writeLocalBids(nextBids);
  return nextBids.find(
    (bid) => String(bid._id || bid.id || bid.bid_id || "") === String(bidId),
  );
};

const normalizeBidMessageRecord = (message = {}) =>
  normalizeBid({
    _id:
      message._id ||
      message.id ||
      message.chatId ||
      message.conversationId ||
      message._key ||
      `chat-bid-${message.createdAt || Date.now()}`,
    listing_id: parseTaggedLine(message.message, "Listing ID"),
    mode: parseTaggedLine(message.message, "Mode") || "buy",
    title: parseTaggedLine(message.message, "Vehicle"),
    listedPrice: parseTaggedLine(message.message, "Listed Price"),
    bidAmount: parseTaggedLine(message.message, "Bid Amount"),
    bidderName: parseTaggedLine(message.message, "Bidder Name"),
    bidderEmail: parseTaggedLine(message.message, "Bidder Email"),
    approvedPrice: parseTaggedLine(message.message, "Approved Price"),
    status:
      parseTaggedLine(message.message, "Status") ||
      message.bidStatus ||
      message.status ||
      "pending",
    createdAt: message.createdAt || "",
    adminNote:
      parseTaggedLine(message.message, "Admin Note") ||
      message.adminNote ||
      "",
    userId:
      message.userId ||
      message.user_id ||
      message.customerId ||
      message.customer_id ||
      message.senderId ||
      message.sender_id ||
      message.receiverId ||
      message.receiver_id ||
      "",
    conversationId:
      message.conversationId ||
      message.conversation_id ||
      message.chatId ||
      message.chat_id ||
      "",
    source: "chat",
  });

const fetchChatBackedBids = async () => {
  const conversations = await fetchAdminConversations();
  const messageGroups = await Promise.all(
    conversations.map(async (conversation) => {
      const conversationId =
        conversation.conversationId || conversation.chatId || "";
      const userId = conversation.user?._id || conversation.user?.id || "";

      try {
        return await fetchConversationMessages({
          conversationId,
          userId,
        });
      } catch (_error) {
        return [];
      }
    }),
  );

  return messageGroups
    .flat()
    .filter((message) => isBidMessage(message))
    .map(normalizeBidMessageRecord)
    .filter(Boolean);
};

const findLatestBidForListing = (bids = [], listingId, mode, currentUserId = "") => {
  const normalizedMode = String(mode || "").toLowerCase();
  const matchingBids = bids.filter((bid) => {
    const bidUserId = String(
      bid.userId ||
        bid.user_id ||
        bid.user?.id ||
        bid.user?._id ||
        bid.user?.user_id ||
        "",
    );

    const matchesUser = currentUserId ? bidUserId === String(currentUserId) : true;

    return (
      String(getListingIdFromBid(bid) || bid.listingId || "") === String(listingId) &&
      String(bid.mode || "").toLowerCase() === normalizedMode &&
      matchesUser
    );
  });

  if (matchingBids.length === 0) {
    return null;
  }

  const getStatusPriority = (bid) => {
    const status = normalizeBidStatus(bid.status);

    if (status === "accepted") {
      return 3;
    }

    if (status === "rejected") {
      return 2;
    }

    if (status === "pending") {
      return 1;
    }

    return 0;
  };

  return matchingBids.sort((left, right) => {
    const statusDelta = getStatusPriority(right) - getStatusPriority(left);

    if (statusDelta !== 0) {
      return statusDelta;
    }

    const leftTime = new Date(left.updatedAt || left.createdAt || 0).getTime();
    const rightTime = new Date(right.updatedAt || right.createdAt || 0).getTime();
    return rightTime - leftTime;
  })[0];
};

const fetchChatBackedUserBid = async (listingId, mode, currentUserId) => {
  if (!currentUserId) {
    return null;
  }

  const messages = await fetchUserConversationMessages(currentUserId);
  const bidMessages = messages
    .filter((message) => isBidMessage(message))
    .map(normalizeBidMessageRecord)
    .filter(Boolean);

  return findLatestBidForListing(bidMessages, listingId, mode, currentUserId);
};

export const normalizeBidStatus = (value) =>
  BID_STATUS_ALIASES[String(value || "pending").trim().toLowerCase()] || "pending";

export const formatCurrency = (value) =>
  `NPR ${parseAmount(value).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

export const getListingIdFromBid = (bid = {}) =>
  String(
    bid.listing_id?._id ||
      bid.listing_id?.id ||
      bid.listing_id?.listing_id ||
      bid.listingId?._id ||
      bid.listingId?.id ||
      bid.listingId?.listing_id ||
      bid.listing_id ||
      bid.listingId ||
      bid.car_id ||
      bid.carId ||
      "",
  );

export const getBidUserName = (bid = {}) =>
  bid.user_id?.name ||
  bid.user?.name ||
  bid.bidder?.name ||
  bid.bidderName ||
  bid.name ||
  "Unknown user";

export const getBidUserEmail = (bid = {}) =>
  bid.user_id?.email ||
  bid.user?.email ||
  bid.bidder?.email ||
  bid.bidderEmail ||
  bid.email ||
  "NA";

export const getBidVehicleTitle = (bid = {}) => {
  const listing = bid.listing_id || bid.listingId || bid.vehicle || {};
  const make = listing.make || bid.make || "";
  const model = listing.model || bid.model || "";
  const title = listing.title || bid.title || [make, model].filter(Boolean).join(" ");

  return title || "Vehicle listing";
};

export const normalizeBid = (bid = {}) => {
  if (!bid || typeof bid !== "object") {
    return null;
  }

  const listedPrice =
    bid.listedPrice ??
    bid.listed_price ??
    bid.originalPrice ??
    bid.original_price ??
    bid.askingPrice ??
    bid.asking_price ??
    bid.listing_id?.price ??
    bid.listingId?.price ??
    0;

  const amount =
    bid.bidAmount ??
    bid.bid_amount ??
    bid.amount ??
    bid.offer ??
    bid.price ??
    0;

  const approvedPrice =
    bid.approvedPrice ??
    bid.approved_price ??
    bid.finalAmount ??
    bid.final_amount ??
    bid.acceptedAmount ??
    bid.accepted_amount ??
    amount;

  const normalizedApprovedPrice = parseAmount(approvedPrice);
  const rawStatus =
    bid.status ??
    bid.bidStatus ??
    bid.bid_status ??
    bid.approvalStatus ??
    bid.approval_status ??
    bid.decision ??
    bid.bidDecision ??
    bid.bid_decision ??
    (bid.isAccepted === true ? "accepted" : undefined) ??
    (bid.approved === true ? "accepted" : undefined) ??
    (bid.isRejected === true ? "rejected" : undefined) ??
    (bid.rejected === true ? "rejected" : undefined);

  return {
    ...bid,
    id: String(bid._id || bid.id || bid.bidId || bid.bid_id || ""),
    listingId: getListingIdFromBid(bid),
    listedPrice: parseAmount(listedPrice),
    bidAmount: parseAmount(amount),
    approvedPrice: normalizedApprovedPrice,
    status: normalizeBidStatus(rawStatus),
    mode: String(bid.mode || bid.type || "buy").toLowerCase(),
    adminNote:
      bid.adminNote ||
      bid.admin_note ||
      bid.note ||
      bid.message ||
      "",
    createdAt: bid.createdAt || bid.created_at || bid.date || "",
    updatedAt: bid.updatedAt || bid.updated_at || "",
    userName: getBidUserName(bid),
    userEmail: getBidUserEmail(bid),
    vehicleTitle: getBidVehicleTitle(bid),
  };
};

const fetchFirstSuccessful = async (requests = []) => {
  let lastError = null;

  for (const request of requests) {
    try {
      const response = await api(request);
      return response;
    } catch (error) {
      lastError = error;

      if (error.response?.status && error.response.status !== 404) {
        throw error;
      }
    }
  }

  throw lastError || new Error("Unable to complete the request.");
};

const fetchFirstSuccessfulPayload = async (requests = []) => {
  let lastError = null;

  for (const request of requests) {
    try {
      const response = await api(request);
      return getResponsePayload(response);
    } catch (error) {
      lastError = error;

      if (error.response?.status && error.response.status !== 404) {
        throw error;
      }
    }
  }

  throw lastError || new Error("Unable to complete the request.");
};

const extractBidRecord = (payload) => {
  if (Array.isArray(payload)) {
    return payload[0] || null;
  }

  if (payload?.bid) {
    return payload.bid;
  }

  if (payload?.data && !Array.isArray(payload.data)) {
    return payload.data;
  }

  return payload;
};

const extractBidCandidates = (payload) => {
  if (!payload) {
    return [];
  }

  if (Array.isArray(payload)) {
    return payload;
  }

  if (payload.bid && typeof payload.bid === "object") {
    return [payload.bid];
  }

  if (payload.data) {
    if (Array.isArray(payload.data)) {
      return payload.data;
    }

    if (payload.data && typeof payload.data === "object") {
      return [payload.data];
    }
  }

  const nestedArray = getArrayFromPayload(payload);
  if (nestedArray.length > 0) {
    return nestedArray;
  }

  if (typeof payload === "object") {
    return [payload];
  }

  return [];
};

export const fetchMyBidForListing = async (
  listingId,
  mode,
  options = {},
) => {
  const currentUserId = getCurrentUserId();
  const forceRefresh = options?.forceRefresh === true;

  if (forceRefresh) {
    resetBackendAvailability("userBidLookup");
  }

  if (!forceRefresh && isBackendMarkedUnavailable("userBidLookup")) {
    try {
      const chatBid = await fetchChatBackedUserBid(listingId, mode, currentUserId);
      if (chatBid) {
        syncBidToLocalStore(chatBid);
        return chatBid;
      }
    } catch (_error) {}

    const localBid = findLatestBidForListing(
      readLocalBids().map(normalizeBid).filter(Boolean),
      listingId,
      mode,
      currentUserId,
    );

    return localBid || null;
  }

  try {
    const response = await fetchFirstSuccessful([
      { method: "get", url: `/api/bids/${listingId}/${mode}` },
      { method: "get", url: `/api/bids/approval/${listingId}/${mode}` },
    ]);

    markBackendAvailable("userBidLookup");
    const payload = getResponsePayload(response);
    const candidates = extractBidCandidates(payload)
      .map(normalizeBid)
      .filter(Boolean);
    const normalized =
      findLatestBidForListing(candidates, listingId, mode, currentUserId) ||
      normalizeBid(extractBidRecord(payload));
    if (normalized?.listingId) {
      syncBidToLocalStore(normalized);
    }
    return normalized?.listingId ? normalized : null;
  } catch (error) {
    if (error.response?.status === 401) {
      throw error;
    }

    markBackendUnavailable("userBidLookup");
    try {
      const chatBid = await fetchChatBackedUserBid(listingId, mode, currentUserId);
      if (chatBid) {
        syncBidToLocalStore(chatBid);
        return chatBid;
      }
    } catch (_error) {}

    const localBid = findLatestBidForListing(
      readLocalBids().map(normalizeBid).filter(Boolean),
      listingId,
      mode,
      currentUserId,
    );

    return localBid || null;
  }
};

export const submitBid = async ({ listingId, mode, bidAmount }) => {
  const payload = {
    listingId: String(listingId),
    listing_id: String(listingId),
    mode,
    bidAmount: Number(bidAmount),
    bid_amount: Number(bidAmount),
    amount: Number(bidAmount),
  };
  const storedUser = getStoredUser() || {};
  const currentUserId = getCurrentUserId();
  const bidMessagePayload = {
    senderId: currentUserId,
    sender_id: currentUserId,
    senderRole: "user",
    role: "user",
    userId: currentUserId,
    user_id: currentUserId,
    receiverId: "admin",
    receiver_id: "admin",
    customerId: currentUserId,
    customer_id: currentUserId,
    messageType: "bid_request",
    listingId: String(listingId),
    listing_id: String(listingId),
    mode,
    bidAmount: Number(bidAmount),
    bid_amount: Number(bidAmount),
    message: buildAdminBidMessage({
      listingId,
      mode,
      bidAmount,
      listedPrice: 0,
      vehicleTitle: "",
      userName: storedUser?.name || localStorage.getItem("name") || "User",
      userEmail: storedUser?.email || localStorage.getItem("email") || "NA",
    }),
  };

  try {
    const response = await api.post("/api/bids", payload);
    try {
      await sendChatMessage(bidMessagePayload);
    } catch (_error) {}
    markBackendAvailable("submitBid");
    const normalizedBid = normalizeBid(extractBidRecord(getResponsePayload(response)));
    if (normalizedBid?.listingId) {
      syncBidToLocalStore({
        ...normalizedBid,
        mode,
        listingId: normalizedBid.listingId || String(listingId),
        listing_id: normalizedBid.listingId || String(listingId),
        bidAmount: normalizedBid.bidAmount || Number(bidAmount),
        status: normalizedBid.status || "pending",
      });
    } else {
      syncBidToLocalStore({
        listingId: String(listingId),
        listing_id: String(listingId),
        mode,
        bidAmount: Number(bidAmount),
        status: "pending",
      });
    }
    emitBidUpdate();
    return normalizedBid;
  } catch (error) {
    if (error.response?.status === 401) {
      throw error;
    }

    markBackendUnavailable("submitBid");
    try {
      await sendChatMessage(bidMessagePayload);
    } catch (_error) {}
    const fallbackBid = normalizeBid(buildLocalBidRecord({ listingId, mode, bidAmount }));
    emitBidUpdate();
    return fallbackBid;
  }
};

export const fetchAdminBids = async (status = "") => {
  const normalizedStatus = String(status || "").trim().toLowerCase();

  if (isBackendMarkedUnavailable("adminBids")) {
    try {
      const chatBackedBids = await fetchChatBackedBids();
      if (chatBackedBids.length > 0) {
        return normalizedStatus
          ? chatBackedBids.filter((bid) => bid.status === normalizedStatus)
          : chatBackedBids;
      }
    } catch (_error) {}

    const localBids = readLocalBids().map(normalizeBid).filter(Boolean);
    return normalizedStatus
      ? localBids.filter((bid) => bid.status === normalizedStatus)
      : localBids;
  }

  try {
    const response = await tryApiRequests(
      [
        {
          method: "get",
          url: normalizedStatus
            ? `/api/admin/bids?status=${encodeURIComponent(normalizedStatus)}`
            : "/api/admin/bids",
        },
        { method: "get", url: "/api/admin/bids/all" },
        { method: "get", url: "/api/bids" },
        { method: "get", url: "/api/bids/all" },
        { method: "get", url: "/api/bids/my-bids" },
      ],
      {
        validateResponse: (result) => {
          const payload = getResponsePayload(result);

          if (Array.isArray(payload)) {
            return true;
          }

          if (!payload || typeof payload !== "object") {
            return false;
          }

          const possibleArrays = getArrayFromPayload(payload);
          return Array.isArray(possibleArrays);
        },
      },
    );

    markBackendAvailable("adminBids");
    const payload = getResponsePayload(response);
    const items = getArrayFromPayload(payload);
    const normalizedApiBids = items.map(normalizeBid).filter(Boolean);

    if (normalizedApiBids.length > 0) {
      return normalizedStatus
        ? normalizedApiBids.filter((bid) => bid.status === normalizedStatus)
        : normalizedApiBids;
    }
  } catch (_error) {
    markBackendUnavailable("adminBids");
  }

  try {
    const chatBackedBids = await fetchChatBackedBids();
    if (chatBackedBids.length > 0) {
      return normalizedStatus
        ? chatBackedBids.filter((bid) => bid.status === normalizedStatus)
        : chatBackedBids;
    }
  } catch (_error) {}

  const localBids = readLocalBids().map(normalizeBid).filter(Boolean);
  return normalizedStatus
    ? localBids.filter((bid) => bid.status === normalizedStatus)
    : localBids;
};

export const updateBidStatus = async (bidId, status, adminNote = "") => {
  const normalizedStatus = normalizeBidStatus(status);
  const response = await api.patch(`/api/bids/${bidId}/status`, {
    status: normalizedStatus,
    adminNote,
    admin_note: adminNote,
    note: adminNote,
  });

  return normalizeBid(extractBidRecord(getResponsePayload(response)));
};

const syncAdminDecisionMessage = async ({
  resolvedBid,
  normalizedResponseBid,
  status,
  adminNote,
}) => {
  if (!(resolvedBid?.userId || resolvedBid?.user_id)) {
    return;
  }

  try {
    await sendAdminChatMessage({
      userId: resolvedBid.userId || resolvedBid.user_id,
      conversationId: resolvedBid.conversationId || "",
      chatId: resolvedBid.conversationId || "",
      message: buildBidDecisionMessage({
        listingId: normalizedResponseBid?.listingId || resolvedBid.listingId,
        mode: normalizedResponseBid?.mode || resolvedBid.mode,
        status,
        approvedPrice:
          status === "accepted"
            ? normalizedResponseBid?.approvedPrice || normalizedResponseBid?.bidAmount
            : 0,
        bidAmount: normalizedResponseBid?.bidAmount || resolvedBid.bidAmount,
        vehicleTitle: normalizedResponseBid?.vehicleTitle || resolvedBid.vehicleTitle,
        adminNote,
      }),
    });
  } catch (_error) {}
};

const performAdminBidDecision = async ({
  bidId,
  status,
  adminNote,
  dedicatedEndpoint,
}) => {
  try {
    const response = await api.patch(dedicatedEndpoint, {
      adminNote,
      admin_note: adminNote,
      note: adminNote,
    });

    return normalizeBid(extractBidRecord(getResponsePayload(response)));
  } catch (error) {
    const statusCode = error.response?.status;

    if ([404, 405].includes(statusCode)) {
      return updateBidStatus(bidId, status, adminNote);
    }

    throw error;
  }
};

export const acceptBid = async (bidOrBidId, adminNote = "") => {
  const resolvedBid =
    typeof bidOrBidId === "object" && bidOrBidId !== null ? bidOrBidId : null;
  const bidId = resolvedBid?.id || resolvedBid?._id || bidOrBidId;

  try {
    const normalizedResponseBid = await performAdminBidDecision({
      bidId,
      status: "accepted",
      adminNote,
      dedicatedEndpoint: `/api/admin/bids/${bidId}/accept`,
    });

    markBackendAvailable("adminBidActions");
    await syncAdminDecisionMessage({
      resolvedBid,
      normalizedResponseBid,
      status: "accepted",
      adminNote,
    });
    emitBidUpdate();
    return normalizedResponseBid;
  } catch (error) {
    if (error.response?.status) {
      throw error;
    }

    markBackendUnavailable("adminBidActions");
    const fallbackBid = normalizeBid(
      updateLocalBidRecord(bidId, {
        status: "accepted",
        approvedPrice:
          readLocalBids().find(
            (bid) => String(bid._id || bid.id || "") === String(bidId),
          )?.bidAmount || 0,
        adminNote,
        admin_note: adminNote,
      }),
    );
    await syncAdminDecisionMessage({
      resolvedBid,
      normalizedResponseBid: fallbackBid,
      status: "accepted",
      adminNote,
    });
    emitBidUpdate();
    return fallbackBid;
  }
};

export const rejectBid = async (bidOrBidId, adminNote = "") => {
  const resolvedBid =
    typeof bidOrBidId === "object" && bidOrBidId !== null ? bidOrBidId : null;
  const bidId = resolvedBid?.id || resolvedBid?._id || bidOrBidId;

  try {
    const normalizedResponseBid = await performAdminBidDecision({
      bidId,
      status: "rejected",
      adminNote,
      dedicatedEndpoint: `/api/admin/bids/${bidId}/reject`,
    });

    markBackendAvailable("adminBidActions");
    await syncAdminDecisionMessage({
      resolvedBid,
      normalizedResponseBid,
      status: "rejected",
      adminNote,
    });
    emitBidUpdate();
    return normalizedResponseBid;
  } catch (error) {
    if (error.response?.status) {
      throw error;
    }

    markBackendUnavailable("adminBidActions");
    const fallbackBid = normalizeBid(
      updateLocalBidRecord(bidId, {
        status: "rejected",
        adminNote,
        admin_note: adminNote,
      }),
    );
    await syncAdminDecisionMessage({
      resolvedBid,
      normalizedResponseBid: fallbackBid,
      status: "rejected",
      adminNote,
    });
    emitBidUpdate();
    return fallbackBid;
  }
};

export const saveBidCheckoutContext = (value) => {
  localStorage.setItem(BID_CHECKOUT_STORAGE_KEY, JSON.stringify(value));
};

export const getBidCheckoutContext = () => {
  try {
    const rawValue = localStorage.getItem(BID_CHECKOUT_STORAGE_KEY);
    return rawValue ? JSON.parse(rawValue) : null;
  } catch (_error) {
    return null;
  }
};

export const clearBidCheckoutContext = () => {
  localStorage.removeItem(BID_CHECKOUT_STORAGE_KEY);
  emitBidUpdate();
};

export const getBidFallbackMode = () => ({
  userBidLookup: isBackendMarkedUnavailable("userBidLookup"),
  submitBid: isBackendMarkedUnavailable("submitBid"),
  adminBids: isBackendMarkedUnavailable("adminBids"),
  adminBidActions: isBackendMarkedUnavailable("adminBidActions"),
});
