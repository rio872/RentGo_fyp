import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CreditCard, DollarSignIcon as PaypalLogo, Wallet } from "lucide-react";
import API_BASE_URL from "../config/apiConfig";
import api from "../utils/api";
import { getStoredUser } from "../utils/auth";
import {
  getKhaltiUserFacingError,
  KHALTI_INITIATE_ENDPOINTS,
  setStoredKhaltiContext,
} from "../utils/khalti";
import {
  clearBidCheckoutContext,
  fetchMyBidForListing,
  formatCurrency,
  getBidCheckoutContext,
} from "../utils/bids";
import {
  clearStoredRentCheckout,
  getStoredRentCheckout,
} from "../utils/rentCheckout";

export default function Payment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState("credit");
  const [formData, setFormData] = useState({
    cardNumber: "",
    expiryDate: "",
    cvv: "",
    name: "",
    email: "",
    paypalEmail: "",
  });
  const [errors, setErrors] = useState({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [khaltiError, setKhaltiError] = useState("");
  const [carPrice, setCarPrice] = useState(null);
  const [approvedBid, setApprovedBid] = useState(null);
  const [bidContext, setBidContext] = useState(() => getBidCheckoutContext());
  const [rentCheckout, setRentCheckout] = useState(() => getStoredRentCheckout());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const userId = localStorage.getItem("id");
  const purpose = localStorage.getItem("paymentPurpose") || "buy";
  const storedUser = getStoredUser();
  const customerName =
    storedUser?.name ||
    localStorage.getItem("name") ||
    localStorage.getItem("adminName") ||
    "";
  const customerEmail =
    storedUser?.email || localStorage.getItem("email") || "";
  const customerPhone = String(
    storedUser?.mobile ||
      storedUser?.mobileno ||
      storedUser?.phone ||
      localStorage.getItem("mobile") ||
      localStorage.getItem("mobileno") ||
      localStorage.getItem("phone") ||
      "",
  ).trim();
  const customerDetails = {
    ...(userId ? { id: String(userId), userId: String(userId) } : {}),
    ...(customerName ? { name: customerName } : {}),
    ...(customerEmail ? { email: customerEmail } : {}),
    ...(customerPhone ? { phone: customerPhone, mobile: customerPhone } : {}),
  };

  useEffect(() => {
    let mounted = true;

    const fetchCheckoutContext = async () => {
      try {
        setLoading(true);
        const listingResponse = await api.get(`/api/listings/listings/${id}`);
        const data = listingResponse.data;
        const listingPrice = data?.price?.$numberDecimal
          ? parseFloat(data.price.$numberDecimal)
          : Number(data?.price || 0);

        if (!listingPrice) {
          throw new Error("Invalid price data");
        }

        const storedContext = getBidCheckoutContext();
        const isMatchingStoredContext =
          String(storedContext?.listingId || "") === String(id) &&
          String(storedContext?.mode || "").toLowerCase() ===
            String(purpose || "").toLowerCase();

        let matchedApprovedBid = null;
        let nextBidContext = isMatchingStoredContext ? storedContext : null;

        try {
          const currentBid = await fetchMyBidForListing(id, purpose);

          if (
            currentBid?.status === "accepted" &&
            (!storedContext?.bidId ||
              !isMatchingStoredContext ||
              String(storedContext.bidId) === String(currentBid.id))
          ) {
            matchedApprovedBid = currentBid;
            nextBidContext = {
              ...(isMatchingStoredContext ? storedContext : {}),
              listingId: String(id),
              mode: String(purpose || "").toLowerCase(),
              bidId: String(currentBid.id || ""),
              approvedPrice: Number(
                currentBid.approvedPrice || currentBid.bidAmount || 0,
              ),
              listedPrice: listingPrice,
              useApprovedBid: true,
            };
          } else if (storedContext?.useApprovedBid && isMatchingStoredContext) {
            clearBidCheckoutContext();
            nextBidContext = null;
          }
        } catch (bidError) {
          if (bidError.response?.status !== 404) {
            throw bidError;
          }

          if (storedContext?.useApprovedBid && isMatchingStoredContext) {
            clearBidCheckoutContext();
            nextBidContext = null;
          }
        }

        if (!mounted) {
          return;
        }

        setCarPrice(listingPrice);
        setApprovedBid(matchedApprovedBid);
        setBidContext(nextBidContext);
        setRentCheckout(getStoredRentCheckout());
        setError(null);
      } catch (loadError) {
        if (mounted) {
          setError(loadError.message);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    fetchCheckoutContext();

    return () => {
      mounted = false;
    };
  }, [id, purpose]);

  useEffect(() => {
    if (purpose !== "rent") {
      return;
    }

    const currentRentCheckout = getStoredRentCheckout();

    if (!currentRentCheckout || String(currentRentCheckout.listingId || "") !== String(id)) {
      navigate(`/rent-car/${id}`, { replace: true });
      return;
    }

    if (
      currentRentCheckout.driverOption === "with_driver" &&
      !currentRentCheckout.selectedDriver?.driverId
    ) {
      navigate(`/rent-car/${id}/drivers`, { replace: true });
    }
  }, [id, navigate, purpose]);

  const usingApprovedBid = approvedBid?.status === "accepted";

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-32 w-32 animate-spin rounded-full border-b-2 border-t-2 border-gray-900"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center text-red-500">
        <p>Error: {error}</p>
      </div>
    );
  }

  if (!carPrice) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p>Car not found or price unavailable</p>
      </div>
    );
  }

  const taxRate = 0.08;
  const registrationFee = 300;
  const extraDriverCharge = Number(rentCheckout?.extraDriverCharge || 0);
  const basePrice = Number(
    usingApprovedBid
      ? approvedBid?.approvedPrice || approvedBid?.bidAmount || 0
      : carPrice || 0,
  );
  const checkoutBasePrice = Number((basePrice + extraDriverCharge).toFixed(2));
  const taxAmount = Number((basePrice * taxRate).toFixed(2));
  const totalPrice = Number(
    (checkoutBasePrice + taxAmount + registrationFee).toFixed(2),
  );
  const bookingPrice = Number((checkoutBasePrice * 0.25).toFixed(2));

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    setKhaltiError("");
  };

  const validateForm = () => {
    const nextErrors = {};

    if (paymentMethod === "khalti") {
      setErrors({});
      return true;
    }

    if (paymentMethod === "credit") {
      if (!/^\d{16}$/.test(formData.cardNumber)) {
        nextErrors.cardNumber = "Invalid card number";
      }
      if (!/^\d{2}\/\d{2}$/.test(formData.expiryDate)) {
        nextErrors.expiryDate = "Invalid expiry date (MM/YY)";
      }
      if (!/^\d{3}$/.test(formData.cvv)) {
        nextErrors.cvv = "Invalid CVV";
      }
      if (formData.name.trim().length < 3) {
        nextErrors.name = "Name is required";
      }
    } else if (paymentMethod === "paypal") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.paypalEmail)) {
        nextErrors.paypalEmail = "Invalid email address";
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        nextErrors.email = "Invalid email address";
      }
    } else if (
      formData.email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)
    ) {
      nextErrors.email = "Invalid email address";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleKhaltiPayment = async () => {
    setIsProcessing(true);
    setKhaltiError("");

    try {
      const bookingAmountInRupees = Number(bookingPrice.toFixed(2));
      const amountInPaisa = Math.round(bookingAmountInRupees * 100);
      const currentOrigin =
        typeof window !== "undefined" ? window.location.origin : "";
      const khaltiReturnUrl = `${currentOrigin}/payment-success?listingId=${encodeURIComponent(
        String(id),
      )}`;
      const purchaseOrderId = `ORDER-${id}-${Date.now()}`;
      const customerInfo = {
        ...(customerName ? { name: customerName } : {}),
        ...(customerEmail ? { email: customerEmail } : {}),
        ...(customerPhone ? { phone: customerPhone } : {}),
      };
      const payload = {
        return_url: khaltiReturnUrl,
        website_url: currentOrigin,
        amount: bookingAmountInRupees,
        amount_in_paisa: amountInPaisa,
        purchase_order_id: purchaseOrderId,
        purchase_order_name: `Booking for car ${id}`,
        orderId: purchaseOrderId,
        listingId: String(id),
        listing_id: String(id),
        totalPrice: Number(totalPrice.toFixed(2)),
        paidPrice: bookingAmountInRupees,
        purpose,
        mode: purpose,
        driverOption: rentCheckout?.driverOption || "without_driver",
        driverRequired: Boolean(rentCheckout?.driverRequired),
        selectedDriverId:
          rentCheckout?.selectedDriver?.driverId ||
          rentCheckout?.selectedDriver?._id ||
          null,
        selectedDriver: rentCheckout?.selectedDriver || null,
        bookingStartDate: rentCheckout?.startDate || null,
        bookingEndDate: rentCheckout?.endDate || null,
        extraDriverCharge,
        amount_breakdown: [
          {
            label: "Booking Amount",
            amount: amountInPaisa,
          },
        ],
        product_details: [
          {
            identity: String(id),
            name: `Car Booking ${id}`,
            total_price: amountInPaisa,
            quantity: 1,
            unit_price: amountInPaisa,
          },
        ],
        merchant_username: "car_marketplace",
        merchant_extra: purpose,
        customerName,
        customerEmail,
        customerPhone,
        customerDetails,
        customer_details: customerDetails,
        ...(usingApprovedBid
          ? {
              bidId: approvedBid?.id,
              bid_id: approvedBid?.id,
              approvedPrice: Number(basePrice.toFixed(2)),
              approvedBidPrice: Number(basePrice.toFixed(2)),
              useApprovedBid: true,
              pricingType: "approved_bid",
              pricingSource: "accepted_bid",
            }
          : {
              pricingType: "listed_price",
              pricingSource: "listed_price",
            }),
      };

      if (Object.keys(customerInfo).length > 0) {
        payload.customer_info = customerInfo;
      }

      let response = null;
      let lastError = null;

      for (const endpoint of KHALTI_INITIATE_ENDPOINTS) {
        try {
          response = await api.post(endpoint, payload);
          break;
        } catch (requestError) {
          lastError = requestError;

          if (requestError.response?.status !== 404) {
            throw requestError;
          }
        }
      }

      if (!response) {
        throw lastError || new Error("Unable to reach the Khalti initiate API.");
      }

      const khaltiPayload = response.data?.data || response.data;

      if (!khaltiPayload?.payment_url || !khaltiPayload?.pidx) {
        throw new Error(
          "The backend did not return a valid Khalti payment payload.",
        );
      }

      setStoredKhaltiContext({
        listingId: id,
        purpose,
        amount: bookingAmountInRupees,
        amountInPaisa,
        pidx: khaltiPayload.pidx,
        orderId: purchaseOrderId,
        totalPrice: Number(totalPrice.toFixed(2)),
        paidPrice: bookingAmountInRupees,
        driverOption: rentCheckout?.driverOption || "without_driver",
        selectedDriverName: rentCheckout?.selectedDriverName || null,
        ...(usingApprovedBid
          ? {
              bidId: approvedBid?.id,
              approvedBidPrice: basePrice,
            }
          : {}),
      });

      window.location.assign(khaltiPayload.payment_url);
    } catch (submitError) {
      setKhaltiError(
        getKhaltiUserFacingError(
          submitError,
          "Unable to start the Khalti payment right now.",
        ),
      );
      setIsProcessing(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validateForm()) {
      return;
    }

    if (paymentMethod === "khalti") {
      await handleKhaltiPayment();
      return;
    }

    setIsProcessing(true);

    setTimeout(async () => {
      const paymentMethodMapping = {
        credit: "credit_card",
        paypal: "paypal",
      };

      const mappedPaymentMethod = paymentMethodMapping[paymentMethod];
      const payload = {
        user_id: String(userId),
        transaction_id: `TR${Date.now()}`,
        amount: bookingPrice,
        payment_method: mappedPaymentMethod,
        payment_status: "success",
        formData,
        customerDetails,
        customer_details: customerDetails,
        ...(usingApprovedBid
          ? {
              bid_id: approvedBid?.id,
              approved_bid_price: basePrice,
              pricing_source: "accepted_bid",
            }
          : {
              pricing_source: "listed_price",
            }),
      };

      try {
        const response = await fetch(`${API_BASE_URL}/payments`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });

        const data = await response.json();

        if (response.ok) {
          const carStatusResponse = await fetch(
            `${API_BASE_URL}/api/listings/listings/${id}`,
            {
              method: "PUT",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                listing_status: purpose === "rent" ? "rented" : "sold",
              }),
            },
          );

          if (carStatusResponse.ok) {
            const bookingPayload = {
              listing_id: id,
              listingId: id,
              user_id: String(userId),
              car_id: Number(id),
              transaction_id: payload.transaction_id,
              booking_start_date:
                rentCheckout?.startDate || new Date().toISOString(),
              booking_end_date:
                rentCheckout?.endDate || new Date().toISOString(),
              total_price: totalPrice.toFixed(2),
              paid_price: bookingPrice.toFixed(2),
              booking_status: "confirmed",
              payment_status: "paid",
              purpose,
              driverOption: rentCheckout?.driverOption || "without_driver",
              driverRequired: Boolean(rentCheckout?.driverRequired),
              selectedDriverId:
                rentCheckout?.selectedDriver?.driverId ||
                rentCheckout?.selectedDriver?._id ||
                null,
              selectedDriver: rentCheckout?.selectedDriver || null,
              selectedDriverName: rentCheckout?.selectedDriverName || null,
              extraDriverCharge,
              ...(usingApprovedBid
                ? {
                    bidId: approvedBid?.id,
                    bid_id: approvedBid?.id,
                    approvedPrice: Number(basePrice.toFixed(2)),
                    approved_bid_price: basePrice.toFixed(2),
                    useApprovedBid: true,
                    pricingType: "approved_bid",
                    pricing_source: "accepted_bid",
                  }
                : {
                    pricingType: "listed_price",
                    pricing_source: "listed_price",
                  }),
            };

            const bookingResponse = await api.post("/api/bookings/", bookingPayload);

            if (bookingResponse.status >= 200 && bookingResponse.status < 300) {
              localStorage.removeItem("paymentPurpose");
              clearBidCheckoutContext();
              clearStoredRentCheckout();
              setStep(2);
            } else {
              alert("Payment succeeded, but booking record creation failed.");
            }
          } else {
            alert("Payment succeeded, but car status update failed.");
          }
        } else {
          alert(`Payment failed: ${data.error}`);
        }
      } catch (_error) {
        alert("An unexpected error occurred. Please try again later.");
      } finally {
        setIsProcessing(false);
      }
    }, 5000);
  };

  const handlePaymentMethodChange = (event) => {
    setPaymentMethod(event.target.value);
    setKhaltiError("");
    setErrors({});
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-100 to-gray-200 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl overflow-hidden rounded-xl bg-white shadow-2xl">
        {step === 1 ? (
          <div className="p-8">
            <h1 className="mb-8 text-center text-3xl font-bold text-gray-800">
              Complete Your Booking
            </h1>
            <div className="mb-8 text-center">
              <div className="mb-4 space-y-2">
                <p className="text-sm font-medium uppercase tracking-[0.24em] text-gray-500">
                  {usingApprovedBid ? "Accepted Bid Checkout" : "Standard Checkout"}
                </p>
                {usingApprovedBid ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                    Admin accepted your bid. This checkout is using the approved price of{" "}
                    <span className="font-semibold">{formatCurrency(basePrice)}</span>.
                  </div>
                ) : bidContext?.useApprovedBid ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                    Your approved bid could not be confirmed, so checkout is using the listed price.
                  </div>
                ) : null}
              </div>
              <p className="text-sm text-gray-500">Base price used for this checkout</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">
                {formatCurrency(basePrice)}
              </p>
              {purpose === "rent" && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm text-slate-700">
                  <p className="font-semibold text-slate-900">Rental options</p>
                  <p className="mt-1">
                    Driver option:{" "}
                    <span className="font-medium">
                      {rentCheckout?.driverOption === "with_driver"
                        ? "With Driver"
                        : "Without Driver"}
                    </span>
                  </p>
                  {rentCheckout?.startDate && rentCheckout?.endDate ? (
                    <p className="mt-1">
                      Rental dates: {rentCheckout.startDate} to {rentCheckout.endDate}
                    </p>
                  ) : null}
                  {rentCheckout?.driverOption === "with_driver" ? (
                    <>
                      <p className="mt-1">
                        Selected driver:{" "}
                        <span className="font-medium">
                          {rentCheckout?.selectedDriverName || "Pending selection"}
                        </span>
                      </p>
                      <p className="mt-1">
                        Driver extra charge: NPR {extraDriverCharge.toFixed(2)}
                      </p>
                    </>
                  ) : null}
                </div>
              )}
              <p className="mt-4 text-4xl font-bold text-green-600">
                NPR {totalPrice.toFixed(2)}
              </p>
              <p className="mt-1 text-sm text-gray-500">
                Total Price (Including {(taxRate * 100).toFixed(0)}% tax and
                registration)
              </p>
              <p className="mt-4 text-2xl font-semibold text-black">
                NPR {bookingPrice.toFixed(2)}
              </p>
              <p className="mt-1 text-sm text-gray-500">
                Booking Amount (25% of subtotal)
              </p>
            </div>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="mb-6 flex justify-center space-x-4">
                {["credit", "paypal", "khalti"].map((method) => (
                  <label
                    key={method}
                    className="flex cursor-pointer items-center space-x-2"
                  >
                    <input
                      type="radio"
                      value={method}
                      checked={paymentMethod === method}
                      onChange={handlePaymentMethodChange}
                      className="form-radio text-green-600"
                    />
                    <span className="capitalize text-gray-700">{method}</span>
                    {method === "credit" && (
                      <CreditCard className="h-5 w-5 text-gray-600" />
                    )}
                    {method === "paypal" && (
                      <PaypalLogo className="h-5 w-5 text-gray-600" />
                    )}
                    {method === "khalti" && (
                      <Wallet className="h-5 w-5 text-purple-600" />
                    )}
                  </label>
                ))}
              </div>

              {paymentMethod === "credit" && (
                <>
                  <div>
                    <label
                      htmlFor="cardNumber"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Card Number
                    </label>
                    <input
                      type="text"
                      id="cardNumber"
                      name="cardNumber"
                      value={formData.cardNumber}
                      onChange={handleInputChange}
                      placeholder="1234 5678 1234 5678"
                      className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-green-500 focus:outline-none focus:ring-green-500 sm:text-sm"
                    />
                    {errors.cardNumber && (
                      <p className="mt-2 text-sm text-red-600">
                        {errors.cardNumber}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="expiryDate"
                        className="block text-sm font-medium text-gray-700"
                      >
                        Expiry Date
                      </label>
                      <input
                        type="text"
                        id="expiryDate"
                        name="expiryDate"
                        value={formData.expiryDate}
                        onChange={handleInputChange}
                        placeholder="MM/YY"
                        className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-green-500 focus:outline-none focus:ring-green-500 sm:text-sm"
                      />
                      {errors.expiryDate && (
                        <p className="mt-2 text-sm text-red-600">
                          {errors.expiryDate}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="cvv"
                        className="block text-sm font-medium text-gray-700"
                      >
                        CVV
                      </label>
                      <input
                        type="password"
                        id="cvv"
                        name="cvv"
                        value={formData.cvv}
                        onChange={handleInputChange}
                        placeholder="123"
                        className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-green-500 focus:outline-none focus:ring-green-500 sm:text-sm"
                      />
                      {errors.cvv && (
                        <p className="mt-2 text-sm text-red-600">
                          {errors.cvv}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="name"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Cardholder Name
                    </label>
                    <input
                      type="text"
                      id="name"
                      name="name"
                      value={formData.name}
                      onChange={handleInputChange}
                      placeholder="John Doe"
                      className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-green-500 focus:outline-none focus:ring-green-500 sm:text-sm"
                    />
                    {errors.name && (
                      <p className="mt-2 text-sm text-red-600">{errors.name}</p>
                    )}
                  </div>
                </>
              )}

              {paymentMethod === "paypal" && (
                <div>
                  <label
                    htmlFor="paypalEmail"
                    className="block text-sm font-medium text-gray-700"
                  >
                    PayPal Email
                  </label>
                  <input
                    type="email"
                    id="paypalEmail"
                    name="paypalEmail"
                    value={formData.paypalEmail}
                    onChange={handleInputChange}
                    placeholder="you@example.com"
                    className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-green-500 focus:outline-none focus:ring-green-500 sm:text-sm"
                  />
                  {errors.paypalEmail && (
                    <p className="mt-2 text-sm text-red-600">
                      {errors.paypalEmail}
                    </p>
                  )}
                </div>
              )}

              {paymentMethod === "khalti" && (
                <div className="rounded-xl border border-purple-200 bg-purple-50 p-4">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-5 w-5 text-purple-600" />
                    <h2 className="text-lg font-semibold text-gray-900">
                      Pay securely with Khalti
                    </h2>
                  </div>
                  <p className="mt-2 text-sm text-gray-600">
                    Clicking the button below will redirect you to Khalti to
                    complete the payment following the official checkout flow.
                  </p>
                </div>
              )}

              {paymentMethod !== "khalti" && (
                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Contact Email
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    placeholder="you@example.com"
                    className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-green-500 focus:outline-none focus:ring-green-500 sm:text-sm"
                  />
                  {errors.email && (
                    <p className="mt-2 text-sm text-red-600">{errors.email}</p>
                  )}
                </div>
              )}

              {khaltiError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                  {khaltiError}
                </div>
              )}

              <button
                type="submit"
                disabled={isProcessing}
                className={`flex w-full justify-center rounded-md border border-transparent px-4 py-2 text-sm font-medium text-white shadow-sm ${
                  isProcessing
                    ? "bg-gray-400"
                    : "bg-black hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-black focus:ring-offset-2"
                }`}
              >
                {isProcessing ? (
                  <div className="flex items-center">
                    <svg
                      className="-ml-1 mr-3 h-5 w-5 animate-spin text-white"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      ></circle>
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      ></path>
                    </svg>
                    Processing...
                  </div>
                ) : paymentMethod === "khalti" ? (
                  "Pay with Khalti"
                ) : (
                  "Confirm Payment"
                )}
              </button>
            </form>
          </div>
        ) : (
          <div className="p-8 text-center">
            <svg
              className="mx-auto h-12 w-12 text-green-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M5 13l4 4L19 7"
              ></path>
            </svg>
            <h2 className="mt-2 text-3xl font-extrabold text-gray-900">
              Thank You for Your Booking!
            </h2>
            <p className="mt-2 text-lg text-gray-600">
              We will get back to you soon!
            </p>
            <p className="mt-4 text-sm text-gray-500">
              Your payment of NPR {bookingPrice.toFixed(2)} has been successfully
              processed.
            </p>
            {usingApprovedBid && (
              <p className="mt-2 text-sm text-emerald-600">
                The approved bid price of {formatCurrency(basePrice)} was used
                for this booking.
              </p>
            )}
            {rentCheckout?.driverOption === "with_driver" ? (
              <p className="mt-2 text-sm text-gray-500">
                Driver assigned: {rentCheckout?.selectedDriverName}
              </p>
            ) : null}
            <p className="mt-2 text-sm text-gray-500">
              We appreciate your business and hope you enjoy your new car! A
              confirmation email has been sent to your provided email address.
            </p>
            <div className="mt-6">
              <button
                onClick={() => navigate("/")}
                className="inline-flex items-center rounded-md border border-transparent bg-black px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
              >
                Go to Home
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
