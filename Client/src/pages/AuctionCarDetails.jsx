import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  BadgeCheck,
  Clock3,
  Gavel,
  Loader2,
  Sparkles,
  Trophy,
} from "lucide-react";
import api from "../utils/api";
import { getStoredUser } from "../utils/auth";
import { tryApiRequests } from "../utils/apiFallback";
import API_BASE_URL from "../config/apiConfig";

const buildHighestBidRequests = (listingId) => [
  { method: "get", url: `/api/bids/highest/${listingId}` },
  { method: "get", url: `/api/bids/listing/${listingId}/highest` },
];

const buildListingBidsRequests = (listingId) => [
  { method: "get", url: `/api/bids/listing/${listingId}` },
  { method: "get", url: `/api/bids/listing/${listingId}/history` },
  { method: "get", url: `/api/bids/history/${listingId}` },
];

const buildPlaceBidRequests = (payload) => [
  { method: "post", url: "/api/bids/place", data: payload },
  { method: "post", url: `/api/bids/listing/${payload.listing_id}`, data: payload },
];

const buildFinalizeRequests = (listingId) => [
  { method: "post", url: `/api/bids/finalize-auction/${listingId}` },
  { method: "post", url: `/api/bids/${listingId}/finalize` },
];

const resolveMoneyValue = (value) => {
  const rawValue = value?.$numberDecimal ?? value;
  const amount = Number(rawValue || 0);
  return Number.isFinite(amount) ? amount : 0;
};

const statusStyles = {
  approved: "bg-emerald-100 text-emerald-800",
  accepted: "bg-emerald-100 text-emerald-800",
  pending: "bg-amber-100 text-amber-800",
  rejected: "bg-red-100 text-red-700",
  outbid: "bg-slate-200 text-slate-700",
};

function AuctionCarDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const storedUser = getStoredUser();
  const currentUserId = storedUser?.id || storedUser?.user_id || "";

  const [car, setCar] = useState(null);
  const [bidAmount, setBidAmount] = useState("");
  const [highestBid, setHighestBid] = useState(0);
  const [bids, setBids] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bidsLoading, setBidsLoading] = useState(true);
  const [placingBid, setPlacingBid] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const loadCar = useCallback(async () => {
    if (isNaN(id)) {
      navigate("/");
      return;
    }

    try {
      setLoading(true);
      const response = await api.get(`/api/listings/listings/${id}`);
      setCar(response.data);
      setFeedback({ type: "", message: "" });
    } catch (error) {
      setFeedback({
        type: "error",
        message: error.response?.data?.message || "Unable to load this auction.",
      });
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  const loadBids = useCallback(async () => {
    try {
      setBidsLoading(true);
      const [highestResponse, bidsResponse] = await Promise.allSettled([
        tryApiRequests(buildHighestBidRequests(id)),
        tryApiRequests(buildListingBidsRequests(id)),
      ]);

      if (highestResponse.status === "fulfilled") {
        const highestPayload = highestResponse.value.data;
        setHighestBid(
          resolveMoneyValue(
            highestPayload?.highestBid ||
              highestPayload?.data?.highestBid ||
              highestPayload?.bidAmount ||
              0,
          ),
        );
      }

      if (bidsResponse.status === "fulfilled") {
        const bidPayload =
          bidsResponse.value.data?.bids ||
          bidsResponse.value.data?.data ||
          bidsResponse.value.data ||
          [];
        setBids(Array.isArray(bidPayload) ? bidPayload : []);
      } else {
        setBids([]);
      }
    } finally {
      setBidsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadCar();
  }, [loadCar]);

  useEffect(() => {
    loadBids();
    const intervalId = window.setInterval(loadBids, 12000);
    return () => window.clearInterval(intervalId);
  }, [loadBids]);

  useEffect(() => {
    const maybeFinalizeAuction = async () => {
      if (!car?.auctionEndTime || new Date() <= new Date(car.auctionEndTime)) {
        return;
      }

      try {
        const response = await tryApiRequests(buildFinalizeRequests(id));
        if (response.data?.winner) {
          setCar((current) => ({ ...current, winner: response.data.winner }));
        }
      } catch (error) {
        // Finalization is best-effort on the frontend.
      }
    };

    maybeFinalizeAuction();
  }, [car?.auctionEndTime, id]);

  const basePrice = useMemo(() => resolveMoneyValue(car?.price), [car?.price]);
  const minimumNextBid = useMemo(
    () => Math.max(basePrice, highestBid) + 1,
    [basePrice, highestBid],
  );
  const isAuctionClosed = useMemo(
    () => Boolean(car?.auctionEndTime) && new Date() > new Date(car.auctionEndTime),
    [car?.auctionEndTime],
  );

  const userBidHistory = useMemo(
    () =>
      bids
        .filter((bid) => {
          const bidderId =
            bid.user_id?._id ||
            bid.user_id?.id ||
            bid.user_id ||
            bid.userId ||
            bid.bidderId;
          return String(bidderId || "") === String(currentUserId);
        })
        .sort(
          (firstBid, secondBid) =>
            new Date(secondBid.createdAt || 0).getTime() -
            new Date(firstBid.createdAt || 0).getTime(),
        ),
    [bids, currentUserId],
  );

  const recentBids = useMemo(
    () =>
      [...bids]
        .sort(
          (firstBid, secondBid) =>
            new Date(secondBid.createdAt || 0).getTime() -
            new Date(firstBid.createdAt || 0).getTime(),
        )
        .slice(0, 6),
    [bids],
  );

  const validateBid = () => {
    const nextAmount = Number(bidAmount);

    if (!currentUserId) {
      return "Please login to place a bid.";
    }

    if (!bidAmount || !Number.isFinite(nextAmount) || nextAmount <= 0) {
      return "Enter a valid bid amount.";
    }

    if (isAuctionClosed) {
      return "This auction has already ended.";
    }

    if (nextAmount < minimumNextBid) {
      return `Your bid must be at least NPR ${minimumNextBid.toLocaleString()}.`;
    }

    return "";
  };

  const handleBid = async () => {
    const validationMessage = validateBid();
    if (validationMessage) {
      setFeedback({ type: "error", message: validationMessage });
      return;
    }

    try {
      setPlacingBid(true);
      const payload = {
        listing_id: id,
        user_id: currentUserId,
        bidAmount: Number(bidAmount),
      };

      const response = await tryApiRequests(buildPlaceBidRequests(payload), {
        validateResponse: (apiResponse) => {
          const data = apiResponse?.data || {};
          if (String(data.flag || "").trim() === "0") return false;
          if (data.success === false) return false;
          return true;
        },
      });

      setFeedback({
        type: "success",
        message: response.data?.message || "Bid placed successfully.",
      });
      setBidAmount("");
      await loadBids();
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error.response?.data?.message || "Failed to place bid. Please try again.",
      });
    } finally {
      setPlacingBid(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-4 text-slate-600 shadow-sm">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading auction details...
        </div>
      </div>
    );
  }

  if (!car) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 text-center">
        <div className="rounded-3xl bg-white px-8 py-10 text-slate-600 shadow-sm">
          {feedback.message || "Auction not found."}
        </div>
      </div>
    );
  }

  const heroImage =
    car.images?.[0]?.url?.startsWith("http")
      ? car.images[0].url
      : `${API_BASE_URL}${car.images?.[0]?.url || ""}`;

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.22),_transparent_32%),linear-gradient(180deg,#f8fafc_0%,#fff7ed_100%)] px-4 py-10">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-8 xl:grid-cols-[1.15fr_0.85fr]">
          <section className="overflow-hidden rounded-[32px] border border-white/70 bg-white/90 shadow-[0_28px_90px_rgba(15,23,42,0.12)]">
            <div className="relative">
              <img
                src={heroImage}
                alt={`${car.make} ${car.model}`}
                className="h-[24rem] w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 flex flex-wrap items-end justify-between gap-4 p-6 text-white">
                <div>
                  <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] backdrop-blur">
                    <Sparkles className="h-4 w-4 text-amber-300" />
                    Live Auction
                  </div>
                  <h1 className="text-4xl font-bold">
                    {car.make} {car.model}
                  </h1>
                  <p className="mt-2 text-sm text-slate-200">
                    {car.carType} • {car.transmission} • {car.fuelType}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/20 bg-white/10 px-5 py-4 text-right backdrop-blur">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-200">
                    Starting Price
                  </p>
                  <p className="mt-2 text-2xl font-bold">
                    NPR {basePrice.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-4 p-6 md:grid-cols-3">
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Highest Bid</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  NPR {highestBid.toLocaleString()}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Auction Ends</p>
                <p className="mt-2 font-semibold text-slate-900">
                  {car.auctionEndTime
                    ? new Date(car.auctionEndTime).toLocaleString()
                    : "Not scheduled"}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Status</p>
                <p className="mt-2 inline-flex rounded-full bg-slate-900 px-3 py-1 text-sm font-semibold text-white">
                  {isAuctionClosed ? "Closed" : "Open for bids"}
                </p>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-[32px] border border-slate-200 bg-slate-950 text-white shadow-[0_28px_90px_rgba(15,23,42,0.18)]">
            <div className="relative px-6 py-7">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(251,191,36,0.22),_transparent_38%),radial-gradient(circle_at_bottom_left,_rgba(59,130,246,0.18),_transparent_36%)]" />
              <div className="relative">
                <div className="mb-6 flex items-center gap-3">
                  <div className="rounded-2xl bg-white/10 p-3">
                    <Gavel className="h-6 w-6 text-amber-300" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold">Premium Bid Lounge</h2>
                    <p className="text-sm text-slate-300">
                      Make your best offer and track the auction in real time.
                    </p>
                  </div>
                </div>

                <div className="rounded-[28px] border border-white/10 bg-white/5 p-5 backdrop-blur">
                  <div className="mb-5 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl bg-white/5 p-4">
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Minimum Next Bid</p>
                      <p className="mt-2 text-xl font-semibold text-white">
                        NPR {minimumNextBid.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white/5 p-4">
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Your Latest Status</p>
                      <p className="mt-2 text-xl font-semibold text-white">
                        {userBidHistory[0]?.status || "No bids yet"}
                      </p>
                    </div>
                  </div>

                  <label className="mb-2 block text-sm font-medium text-slate-200">
                    Your Bid Amount
                  </label>
                  <input
                    type="number"
                    min={minimumNextBid}
                    value={bidAmount}
                    onChange={(event) => setBidAmount(event.target.value)}
                    className="w-full rounded-2xl border border-white/10 bg-slate-900/80 px-4 py-3 text-white outline-none transition focus:border-amber-400"
                    placeholder={`Enter at least NPR ${minimumNextBid.toLocaleString()}`}
                    disabled={isAuctionClosed}
                  />

                  <button
                    type="button"
                    onClick={handleBid}
                    disabled={placingBid || isAuctionClosed}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 px-5 py-3 font-semibold text-slate-950 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {placingBid ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gavel className="h-4 w-4" />}
                    {placingBid ? "Submitting Bid..." : "Submit Bid"}
                  </button>

                  {feedback.message && (
                    <div
                      className={`mt-4 rounded-2xl px-4 py-3 text-sm ${
                        feedback.type === "success"
                          ? "bg-emerald-500/15 text-emerald-200"
                          : "bg-red-500/15 text-red-200"
                      }`}
                    >
                      {feedback.message}
                    </div>
                  )}

                  {car.winner && isAuctionClosed && (
                    <div className="mt-5 rounded-2xl border border-amber-300/30 bg-amber-400/10 p-4">
                      <div className="flex items-center gap-2 text-amber-200">
                        <Trophy className="h-5 w-5" />
                        <span className="font-semibold">Auction Winner</span>
                      </div>
                      <p className="mt-2 text-sm text-slate-100">
                        {car.winner.user_id?.name || car.winner.user?.name || "Winner"} won with
                        {" "}NPR {resolveMoneyValue(car.winner.bidAmount).toLocaleString()}.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_0.9fr]">
          <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="text-2xl font-semibold text-slate-900">Recent Bids</h3>
                <p className="text-sm text-slate-500">Latest offers on this vehicle.</p>
              </div>
              {bidsLoading && <Loader2 className="h-5 w-5 animate-spin text-slate-400" />}
            </div>

            {recentBids.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 px-5 py-8 text-center text-slate-500">
                No bids have been placed yet.
              </div>
            ) : (
              <div className="space-y-3">
                {recentBids.map((bid) => {
                  const bidId = bid._id || bid.id;
                  const amount = resolveMoneyValue(bid.bidAmount);
                  const status = String(bid.status || "pending").toLowerCase();
                  const bidderName =
                    bid.user_id?.name || bid.user?.name || bid.bidderName || "Bidder";

                  return (
                    <div
                      key={bidId}
                      className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:flex-row md:items-center md:justify-between"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{bidderName}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          {bid.createdAt ? new Date(bid.createdAt).toLocaleString() : "Just now"}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-lg font-bold text-slate-900">
                          NPR {amount.toLocaleString()}
                        </span>
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[status] || "bg-slate-200 text-slate-700"}`}
                        >
                          {status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-2xl bg-amber-100 p-3 text-amber-700">
                <BadgeCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-2xl font-semibold text-slate-900">Your Bid History</h3>
                <p className="text-sm text-slate-500">See how your offers are performing.</p>
              </div>
            </div>

            {userBidHistory.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center text-slate-500">
                You haven&apos;t placed a bid on this auction yet.
              </div>
            ) : (
              <div className="space-y-3">
                {userBidHistory.map((bid) => {
                  const bidId = bid._id || bid.id;
                  const status = String(bid.status || "pending").toLowerCase();

                  return (
                    <div
                      key={bidId}
                      className="rounded-2xl border border-slate-200 bg-gradient-to-r from-white to-slate-50 p-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Bid amount</p>
                          <p className="mt-2 text-xl font-bold text-slate-900">
                            NPR {resolveMoneyValue(bid.bidAmount).toLocaleString()}
                          </p>
                        </div>
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[status] || "bg-slate-200 text-slate-700"}`}
                        >
                          {status}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center gap-2 text-sm text-slate-500">
                        <Clock3 className="h-4 w-4" />
                        {bid.createdAt ? new Date(bid.createdAt).toLocaleString() : "Just now"}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default AuctionCarDetails;
