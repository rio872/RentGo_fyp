import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, Loader2, Send, XCircle } from "lucide-react";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { getStoredUser } from "../utils/auth";
import {
  fetchMyBidForListing,
  formatCurrency,
  submitBid,
} from "../utils/bids";

const statusConfig = {
  pending: {
    label: "Pending",
    className: "border-amber-200 bg-amber-50 text-amber-700",
    icon: Clock3,
    message: "Your bid has been sent to admin for review.",
  },
  accepted: {
    label: "Accepted",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    icon: CheckCircle2,
    message: "Admin accepted your bid.",
  },
  rejected: {
    label: "Rejected",
    className: "border-red-200 bg-red-50 text-red-700",
    icon: XCircle,
    message: "Admin rejected your bid.",
  },
};

export default function BidPanel({
  listingId,
  mode,
  listedPrice,
  vehicleTitle,
  onBidStateChange,
}) {
  const navigate = useNavigate();
  const storedUser = getStoredUser();
  const [bidAmount, setBidAmount] = useState(String(listedPrice || ""));
  const [currentBid, setCurrentBid] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const normalizedMode = String(mode || "buy").toLowerCase();
  const isLoggedIn = Boolean(storedUser?.id);

  const loadCurrentBid = useCallback(async (withSpinner = true, forceRefresh = false) => {
    try {
      if (withSpinner) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      const bid = await fetchMyBidForListing(listingId, normalizedMode, {
        forceRefresh,
      });
      setCurrentBid(bid);
      setError("");

      if (bid?.bidAmount) {
        setBidAmount(String(bid.bidAmount));
      }
    } catch (loadError) {
      if (loadError.response?.status === 404) {
        setCurrentBid(null);
        setError("");
      } else {
        setError(
          loadError.response?.data?.message ||
            "Unable to load your current bid status.",
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [listingId, normalizedMode]);

  useEffect(() => {
    setBidAmount(String(listedPrice || ""));
  }, [listedPrice]);

  useEffect(() => {
    if (!listingId || !normalizedMode || !isLoggedIn) {
      setLoading(false);
      setCurrentBid(null);
      return;
    }

    loadCurrentBid(true);
  }, [isLoggedIn, listingId, loadCurrentBid, normalizedMode]);

  const currentStatus = currentBid?.status || null;
  const statusMeta = currentStatus ? statusConfig[currentStatus] : null;
  const StatusIcon = statusMeta?.icon || Clock3;
  const canSubmitBid = !currentStatus || currentStatus === "rejected";

  useEffect(() => {
    if (!loading) {
      onBidStateChange?.(currentBid);
    }
  }, [currentBid, loading, onBidStateChange]);

  const bidDelta = useMemo(() => {
    const amount = Number(bidAmount || 0);
    return amount - Number(listedPrice || 0);
  }, [bidAmount, listedPrice]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!isLoggedIn) {
      toast.error("Please log in to place a bid.");
      navigate("/login");
      return;
    }

    const parsedBid = Number(bidAmount);

    if (!Number.isFinite(parsedBid) || parsedBid <= 0) {
      toast.error("Please enter a valid bid amount.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      await submitBid({
        listingId,
        mode: normalizedMode,
        bidAmount: parsedBid,
      });
      toast.success("Your bid was submitted successfully.");
      await loadCurrentBid(false);
    } catch (submitError) {
      setError(
        submitError.response?.data?.message || "Unable to submit your bid.",
      );
      toast.error(
        submitError.response?.data?.message || "Unable to submit your bid.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-gray-600 dark:bg-gray-700">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-gray-400">
            {normalizedMode === "rent" ? "Rent Bid" : "Buy Bid"}
          </p>
          <h3 className="mt-2 text-2xl font-bold text-slate-900 dark:text-gray-100">
            Negotiate your price
          </h3>
          <p className="mt-2 text-sm text-slate-500 dark:text-gray-300">
            Listed price: <span className="font-semibold">{formatCurrency(listedPrice)}</span>
          </p>
        </div>

        {statusMeta && (
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.className}`}
          >
            <StatusIcon className="h-4 w-4" />
            {statusMeta.label}
          </span>
        )}
      </div>

      <div className="mt-5 rounded-2xl bg-slate-50 p-4 dark:bg-gray-800/70">
        <div className="flex items-center justify-between text-sm text-slate-600 dark:text-gray-300">
          <span>Vehicle</span>
          <span className="font-medium text-slate-900 dark:text-gray-100">
            {vehicleTitle || "Selected vehicle"}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between text-sm text-slate-600 dark:text-gray-300">
          <span>Your offer</span>
          <span className="font-medium text-slate-900 dark:text-gray-100">
            {bidAmount ? formatCurrency(bidAmount) : "Enter a value"}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="text-slate-600 dark:text-gray-300">Difference</span>
          <span
            className={`font-semibold ${
              bidDelta < 0
                ? "text-emerald-600"
                : bidDelta > 0
                  ? "text-amber-600"
                  : "text-slate-700 dark:text-gray-200"
            }`}
          >
            {bidDelta === 0
              ? "Same as listed price"
              : `${bidDelta > 0 ? "+" : "-"}${formatCurrency(Math.abs(bidDelta))}`}
          </span>
        </div>
      </div>

      {!isLoggedIn ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-600 dark:border-gray-500 dark:text-gray-300">
          Log in to submit and track a bid for this vehicle.
        </div>
      ) : loading ? (
        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-600 dark:border-gray-600 dark:text-gray-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading your bid status...
        </div>
      ) : (
        <>
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor={`${normalizedMode}-bid-amount`}
                className="mb-2 block text-sm font-medium text-slate-700 dark:text-gray-200"
              >
                Enter your bid amount
              </label>
              <input
                id={`${normalizedMode}-bid-amount`}
                type="number"
                min="1"
                step="0.01"
                value={bidAmount}
                onChange={(event) => setBidAmount(event.target.value)}
                disabled={submitting}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-slate-900 shadow-sm outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-gray-500 dark:bg-gray-800 dark:text-gray-100 dark:focus:border-gray-300 dark:focus:ring-gray-700"
                placeholder="Enter your offer"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="submit"
                disabled={submitting || !canSubmitBid}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-70 dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-white"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending bid...
                  </>
                ) : currentStatus === "pending" ? (
                  "Bid Pending Review"
                ) : currentStatus === "accepted" ? (
                  "Bid Accepted"
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    {currentStatus === "rejected" ? "Submit New Bid" : "Submit Bid"}
                  </>
                )}
              </button>
            </div>
          </form>

          {statusMeta && (
            <div className={`mt-5 rounded-2xl border px-4 py-4 ${statusMeta.className}`}>
              <div className="flex items-start gap-3">
                <StatusIcon className="mt-0.5 h-5 w-5" />
                <div className="space-y-2">
                  <p className="font-semibold">{statusMeta.message}</p>
                  {currentStatus === "accepted" && (
                    <p className="text-sm">
                      Approved price:{" "}
                      <span className="font-semibold">
                        {formatCurrency(currentBid?.approvedPrice || currentBid?.bidAmount)}
                      </span>
                    </p>
                  )}
                  {currentBid?.bidAmount > 0 && (
                    <p className="text-sm">
                      Submitted bid:{" "}
                      <span className="font-semibold">
                        {formatCurrency(currentBid.bidAmount)}
                      </span>
                    </p>
                  )}
                  {currentBid?.adminNote && (
                    <p className="text-sm">Admin note: {currentBid.adminNote}</p>
                  )}
                  {currentStatus === "pending" && (
                    <p className="text-sm">
                      You already have a pending bid. You cannot submit another bid or continue to payment until admin reviews it.
                    </p>
                  )}
                  {currentStatus === "rejected" && (
                    <p className="text-sm">
                      This bid cannot be used for checkout. You can place a new offer and wait for admin approval.
                    </p>
                  )}
                  {currentStatus === "accepted" && (
                    <p className="text-sm">
                      Your bid is approved. You can continue to payment using the approved price.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => loadCurrentBid(false, true)}
            disabled={refreshing}
            className="mt-4 text-sm font-medium text-slate-600 underline underline-offset-4 transition hover:text-slate-900 disabled:opacity-60 dark:text-gray-300 dark:hover:text-white"
          >
            {refreshing ? "Refreshing bid status..." : "Refresh bid status"}
          </button>
        </>
      )}
    </section>
  );
}
