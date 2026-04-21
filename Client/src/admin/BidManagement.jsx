import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock3, Filter, Loader2, RefreshCcw, XCircle } from "lucide-react";
import { toast } from "react-toastify";
import Sidebar from "./Sidebar";
import {
  acceptBid,
  fetchAdminBids,
  formatCurrency,
  getBidFallbackMode,
  rejectBid,
} from "../utils/bids";

const FILTERS = ["all", "pending", "accepted", "rejected"];

const statusStyles = {
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  accepted: "border-emerald-200 bg-emerald-50 text-emerald-700",
  rejected: "border-red-200 bg-red-50 text-red-700",
};

const getCreatedDate = (value) => {
  if (!value) {
    return "NA";
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "NA" : parsed.toLocaleString();
};

function BidManagement() {
  const [bids, setBids] = useState([]);
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingBidId, setUpdatingBidId] = useState("");
  const [noteDrafts, setNoteDrafts] = useState({});
  const [fallbackMode, setFallbackMode] = useState(() => getBidFallbackMode());

  const loadBids = useCallback(async () => {
    try {
      setLoading(true);
      const nextBids = await fetchAdminBids(filter === "all" ? "" : filter);
      setBids(nextBids);
      setFallbackMode(getBidFallbackMode());
      setNoteDrafts((current) => {
        const drafts = { ...current };

        nextBids.forEach((bid) => {
          if (drafts[bid.id] === undefined) {
            drafts[bid.id] = bid.adminNote || "";
          }
        });

        return drafts;
      });
      setError("");
    } catch (loadError) {
      setFallbackMode(getBidFallbackMode());
      setError(
        loadError.response?.data?.message || "Unable to load bids right now.",
      );
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadBids();
  }, [filter]);

  const handleDecision = async (bidId, decision) => {
    try {
      setUpdatingBidId(String(bidId));
      const note = noteDrafts[bidId] || "";
      const selectedBid =
        bids.find((bid) => String(bid.id) === String(bidId)) || bidId;
      const updatedBid =
        decision === "accepted"
          ? await acceptBid(selectedBid, note)
          : await rejectBid(selectedBid, note);
      const nextStatus = updatedBid?.status || decision;

      setBids((current) =>
        current.map((bid) =>
          String(bid.id) === String(bidId)
            ? {
                ...bid,
                status: nextStatus,
                adminNote: updatedBid?.adminNote ?? note,
                approvedPrice:
                  nextStatus === "accepted"
                    ? updatedBid?.approvedPrice || updatedBid?.bidAmount || bid.bidAmount
                    : 0,
              }
            : bid,
        ),
      );
      toast.success(
        decision === "accepted" ? "Bid accepted successfully." : "Bid rejected successfully.",
      );
      setError("");
      const nextBids = await fetchAdminBids(filter === "all" ? "" : filter);
      setBids(nextBids);
      setFallbackMode(getBidFallbackMode());
    } catch (updateError) {
      const message =
        updateError.response?.data?.message || "Unable to update bid status.";
      setError(message);
      toast.error(message);
    } finally {
      setUpdatingBidId("");
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar />
      <main className="flex-1 px-6 py-6">
        <div className="rounded-[30px] bg-slate-950 px-8 py-8 text-white shadow-[0_30px_90px_rgba(15,23,42,0.24)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-4 inline-flex rounded-2xl bg-white/10 p-3">
                <Filter className="h-7 w-7 text-amber-300" />
              </div>
              <h1 className="text-4xl font-bold">Bid Management</h1>
              <p className="mt-2 text-sm text-slate-300">
                Review vehicle price requests and respond without leaving the dashboard.
              </p>
            </div>

            <button
              type="button"
              onClick={loadBids}
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
            >
              <RefreshCcw className="h-4 w-4" />
              Refresh
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFilter(item)}
              className={`rounded-full px-4 py-2 text-sm font-semibold capitalize transition ${
                filter === item
                  ? "bg-slate-950 text-white"
                  : "bg-white text-slate-700 shadow-sm hover:bg-slate-50"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {fallbackMode.adminBids && (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Dedicated bid APIs are unavailable, so this page is using fallback bid data.
            If the message system is available, new bid submissions can still appear here through admin chat sync.
          </div>
        )}

        <div className="mt-6">
          {loading ? (
            <div className="flex items-center gap-3 rounded-3xl bg-white p-6 text-slate-600 shadow-sm">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading bids...
            </div>
          ) : bids.length === 0 ? (
            <div className="rounded-3xl bg-white p-10 text-center text-slate-500 shadow-sm">
              No bids found for the selected filter.
            </div>
          ) : (
            <div className="space-y-4">
              {bids.map((bid) => {
                const isUpdating = updatingBidId === String(bid.id);
                const isPending = bid.status === "pending";
                const noteValue = noteDrafts[bid.id] ?? bid.adminNote ?? "";

                return (
                  <section
                    key={bid.id}
                    className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
                  >
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <h2 className="text-xl font-bold text-slate-900">
                            {bid.vehicleTitle}
                          </h2>
                          <span
                            className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${statusStyles[bid.status] || "border-slate-200 bg-slate-50 text-slate-700"}`}
                          >
                            {bid.status}
                          </span>
                          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                            {bid.mode}
                          </span>
                        </div>

                        <div className="grid gap-3 text-sm text-slate-600 sm:grid-cols-2 xl:grid-cols-4">
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Bidder
                            </p>
                            <p className="mt-1 font-semibold text-slate-900">
                              {bid.userName}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Email
                            </p>
                            <p className="mt-1 font-semibold text-slate-900">
                              {bid.userEmail}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Listed Price
                            </p>
                            <p className="mt-1 font-semibold text-slate-900">
                              {formatCurrency(bid.listedPrice)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Bid Amount
                            </p>
                            <p className="mt-1 font-semibold text-slate-900">
                              {formatCurrency(bid.bidAmount)}
                            </p>
                          </div>
                        </div>

                        <div className="grid gap-3 text-sm text-slate-600 sm:grid-cols-2 xl:grid-cols-3">
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Created
                            </p>
                            <p className="mt-1 font-semibold text-slate-900">
                              {getCreatedDate(bid.createdAt)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Approved Price
                            </p>
                            <p className="mt-1 font-semibold text-slate-900">
                              {bid.status === "accepted"
                                ? formatCurrency(bid.approvedPrice || bid.bidAmount)
                                : "NA"}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Listing ID
                            </p>
                            <p className="mt-1 font-semibold text-slate-900">
                              {bid.listingId || "NA"}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="w-full max-w-xl space-y-3">
                        <label className="block text-sm font-medium text-slate-700">
                          Admin Note
                        </label>
                        <textarea
                          rows="4"
                          value={noteValue}
                          onChange={(event) =>
                            setNoteDrafts((current) => ({
                              ...current,
                              [bid.id]: event.target.value,
                            }))
                          }
                          className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                          placeholder="Optional note for this bidder"
                        />

                        <div className="flex flex-col gap-3 sm:flex-row">
                          <button
                            type="button"
                            onClick={() => handleDecision(bid.id, "accepted")}
                            disabled={isUpdating || !isPending}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-70"
                          >
                            {isUpdating ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4" />
                            )}
                            Accept
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDecision(bid.id, "rejected")}
                            disabled={isUpdating || !isPending}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-70"
                          >
                            {isUpdating ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <XCircle className="h-4 w-4" />
                            )}
                            Reject
                          </button>
                        </div>

                        {bid.status === "pending" && (
                          <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                            <Clock3 className="h-4 w-4" />
                            Awaiting admin decision
                          </div>
                        )}
                        {bid.status === "rejected" && (
                          <div className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                            <XCircle className="h-4 w-4" />
                            Bid rejected
                          </div>
                        )}
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default BidManagement;
