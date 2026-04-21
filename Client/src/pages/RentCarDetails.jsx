import { useState, useEffect } from "react";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Share2,
  Heart,
  Star,
  CircleAlert,
  CheckCircle2,
  Clock,
  Shield,
  Truck,
  DollarSign,
  Maximize,
} from "lucide-react";
import { Link, useParams, useNavigate, useLocation } from "react-router-dom";
import TermsAndConditions from "../legal/terms&conditions";
import API_BASE_URL from "../config/apiConfig";
import { fetchMyFavorites, isFavoritedInList, toggleFavorite } from "../utils/favorites";
import BidPanel from "../components/BidPanel";
import {
  clearBidCheckoutContext,
  saveBidCheckoutContext,
} from "../utils/bids";
import {
  getStoredRentCheckout,
  setStoredRentCheckout,
} from "../utils/rentCheckout";

export default function RentCarDetails() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const [car, setCar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [rentalPeriod, setRentalPeriod] = useState("daily");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [favoriteLoading, setFavoriteLoading] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [currentBid, setCurrentBid] = useState(null);
  const [hasResolvedBidState, setHasResolvedBidState] = useState(false);
  const [driverOption, setDriverOption] = useState("without_driver");

  const [selectedAddOns, setSelectedAddOns] = useState({
    insurance: false,
    gps: false,
    childSeat: false,
  });

  const addOnPrices = {
    insurance: 15,
    gps: 5,
    childSeat: 7,
  };

  const [rentalRates, setRentalRates] = useState({
    daily: 0,
    weekly: 0,
    monthly: 0,
  });

  const RENTAL_PERIOD_LABELS = {
    daily: "1 day",
    weekly: "1 week",
    monthly: "1 month",
  };

  const getDisplayValue = (value) => {
    if (value === null || value === undefined) return "NA";
    if (typeof value === "string" && value.trim() === "") return "NA";
    return value;
  };

  const toggleBreakdown = () => {
    setShowBreakdown(!showBreakdown);
  };

  const formatDateForInput = (date) => {
    if (!date) return "";
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const getTodayDate = () => formatDateForInput(new Date());

  const getAutoReturnDate = (pickupDate, period) => {
    if (!pickupDate) return "";

    const date = new Date(pickupDate);
    if (Number.isNaN(date.getTime())) return "";

    if (period === "daily") {
      date.setDate(date.getDate() + 1);
    } else if (period === "weekly") {
      date.setDate(date.getDate() + 7);
    } else if (period === "monthly") {
      date.setMonth(date.getMonth() + 1);
    }

    return formatDateForInput(date);
  };

  const getChargeableDays = (pickupDate, returnDate, period) => {
    if (!pickupDate || !returnDate) return 0;

    if (period === "daily") return 1;
    if (period === "weekly") return 7;

    const start = new Date(pickupDate);
    const end = new Date(returnDate);

    const diffDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
    return diffDays > 0 ? diffDays : 30;
  };

  const validateRentalSelection = () => {
    if (!startDate) {
      toast.error("Please select a pick-up date.");
      return false;
    }

    const expectedReturnDate = getAutoReturnDate(startDate, rentalPeriod);

    if (!expectedReturnDate) {
      toast.error("Please select a valid pick-up date.");
      return false;
    }

    if (endDate !== expectedReturnDate) {
      setEndDate(expectedReturnDate);
      toast.error(
        `${RENTAL_PERIOD_LABELS[rentalPeriod]} rental is fixed automatically.`
      );
      return false;
    }

    return true;
  };

  useEffect(() => {
    if (location.state?.pickupDate) {
      setStartDate(location.state.pickupDate);
    }

    if (location.state?.returnDate) {
      setEndDate(location.state.returnDate);
    }

    if (location.state?.driverOption) {
      setDriverOption(
        String(location.state.driverOption).toLowerCase().includes("with")
          ? "with_driver"
          : "without_driver",
      );
    }
  }, [location.state]);

  useEffect(() => {
    const storedCheckout = getStoredRentCheckout();

    if (String(storedCheckout?.listingId || "") !== String(id || "")) {
      return;
    }

    if (storedCheckout.startDate) {
      setStartDate(storedCheckout.startDate);
    }

    if (storedCheckout.endDate) {
      setEndDate(storedCheckout.endDate);
    }

    if (storedCheckout.rentalPeriod) {
      setRentalPeriod(storedCheckout.rentalPeriod);
    }

    if (storedCheckout.driverOption) {
      setDriverOption(storedCheckout.driverOption);
    }
  }, [id]);

  useEffect(() => {
    if (!startDate) {
      setEndDate("");
      return;
    }

    const nextReturnDate = getAutoReturnDate(startDate, rentalPeriod);
    setEndDate(nextReturnDate);
  }, [startDate, rentalPeriod]);

  useEffect(() => {
    const fetchCarDetails = async () => {
      if (isNaN(id)) {
        navigate("/");
        return;
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/listings/listings/${id}`
        );
        if (!response.ok)
          throw new Error(`HTTP error! status: ${response.status}`);
        const data = await response.json();
        if (!data) throw new Error("No data received");

        const transformedCar = {
          id: data.listing_id,
          make: getDisplayValue(data.make),
          model: getDisplayValue(data.model),
          year: data.year || new Date().getFullYear(),
          mileage: data.mileage || 0,
          carType: data.carType || "NA",
          images:
            data.images && data.images.length > 0
              ? data.images.map((image) => `${API_BASE_URL}${image.url}`)
              : ["/placeholder-car-image.jpg"],
          engine: getDisplayValue(data.engine),
          transmission: getDisplayValue(data.transmission),
          fuelType: getDisplayValue(data.fuelType),
          seatingCapacity: getDisplayValue(data.seatingCapacity),
          exteriorColor: getDisplayValue(data.exteriorColor),
          interiorColor: getDisplayValue(data.interiorColor),
          price: data.price?.$numberDecimal
            ? parseFloat(data.price.$numberDecimal)
            : 0,
          location: getDisplayValue(data.location),
          extraFeatures: {
            gps: data.extraFeatures?.gps || false,
            sunroof: data.extraFeatures?.sunroof || false,
            leatherSeats: data.extraFeatures?.leatherSeats || false,
            backupCamera: data.extraFeatures?.backupCamera || false,
          },
        };

        setCar(transformedCar);
        setRentalRates({
          daily: Math.round(transformedCar.price),
          weekly: Math.round(transformedCar.price * 7),
          monthly: Math.round(transformedCar.price * 30),
        });
        setLoading(false);
      } catch (err) {
        setError(err.message);
        setLoading(false);
      }
    };

    fetchCarDetails();
  }, [id, navigate]);

  useEffect(() => {
    let mounted = true;

    const loadFavoriteState = async () => {
      try {
        const favorites = await fetchMyFavorites();
        if (mounted) {
          setIsWishlisted(isFavoritedInList(favorites, id, "rent"));
        }
      } catch (favoriteError) {
        console.error("Error loading favorites:", favoriteError);
      }
    };

    if (id) {
      loadFavoriteState();
    }

    return () => {
      mounted = false;
    };
  }, [id]);

  const handleProceedToPayment = ({
    useApprovedBid = false,
    approvedPrice = 0,
    bidId = "",
  } = {}) => {
    const userId = localStorage.getItem("id");
    if (!userId) {
      toast.error("You need to login to rent.");
    } else {
      if (!validateRentalSelection()) {
        return;
      }

      if (!startDate || !endDate) {
        toast.error("Please select your pickup and return dates first.");
        return;
      }

      if (calculateTotalPrice() <= 0) {
        toast.error("Please choose a valid rental duration.");
        return;
      }

      localStorage.setItem("paymentPurpose", "rent");
      const rentCheckoutContext = {
        listingId: String(car.id),
        carTitle: `${car.year} ${car.make} ${car.model}`,
        startDate,
        endDate,
        rentalPeriod,
        calculatedRentTotal: Number(calculateTotalPrice() || 0),
        baseDailyPrice: Number(car.price || 0),
        driverOption,
        driverRequired: driverOption === "with_driver",
        selectedDriver: null,
        selectedDriverName: null,
        extraDriverCharge: 0,
      };

      const effectiveBid = currentBid?.status === "accepted" ? currentBid : null;
      const effectiveApprovedPrice =
        approvedPrice > 0
          ? Number(approvedPrice)
          : Number(
              effectiveBid?.approvedPrice || effectiveBid?.bidAmount || 0,
            );
      const effectiveBidId = bidId || effectiveBid?.id || "";

      if (useApprovedBid && effectiveApprovedPrice > 0) {
        saveBidCheckoutContext({
          listingId: String(car.id),
          mode: "rent",
          bidId: String(effectiveBidId),
          approvedPrice: effectiveApprovedPrice,
          listedPrice: Number(car.price || 0),
          vehicleTitle: `${car.year} ${car.make} ${car.model}`,
          useApprovedBid: true,
        });
      } else {
        clearBidCheckoutContext();
      }

      setStoredRentCheckout(rentCheckoutContext);

      if (driverOption === "with_driver") {
        navigate(`/rent-car/${car.id}/drivers`);
        return;
      }

      navigate(`/payment/${car.id}`);
    }
  };

  const calculateTotalPrice = () => {
    if (!startDate || !endDate) return 0;

    let basePrice = 0;
    if (rentalPeriod === "daily") basePrice = rentalRates.daily;
    if (rentalPeriod === "weekly") basePrice = rentalRates.weekly;
    if (rentalPeriod === "monthly") basePrice = rentalRates.monthly;

    const chargeableDays = getChargeableDays(startDate, endDate, rentalPeriod);

    const addOnsCost = Object.entries(selectedAddOns)
      .filter(([_, value]) => value)
      .reduce((total, [key]) => total + addOnPrices[key] * chargeableDays, 0);

    return basePrice + addOnsCost;
  };

  if (loading)
    return (
      <div className="flex justify-center items-center min-h-screen">
        <p>Loading car details...</p>
      </div>
    );

  if (error)
    return (
      <div className="flex justify-center items-center min-h-screen text-red-500">
        <p>Error: {error}</p>
      </div>
    );

  if (!car)
    return (
      <div className="flex justify-center items-center min-h-screen">
        <p>Car not found</p>
      </div>
    );

  const currentBidStatus = currentBid?.status || "";
  const canProceedToPayment =
    hasResolvedBidState && currentBidStatus === "accepted";

  const paymentActionLabel =
    !hasResolvedBidState
      ? "Checking bid status..."
      : currentBidStatus === "accepted"
        ? "Reserve with Approved Bid"
        : currentBidStatus === "pending"
          ? "Payment locked until bid is accepted"
          : currentBidStatus === "rejected"
            ? "Submit a new bid to continue"
            : "Approved bid required for payment";

  const handleShare = () => {
    if (navigator.share) {
      navigator
        .share({
          title: document.title,
          url: window.location.href,
        })
        .catch((error) => console.error("Error sharing:", error));
    } else {
      const shareUrl = `https://twitter.com/intent/tweet?url=${encodeURIComponent(
        window.location.href
      )}&text=${encodeURIComponent(document.title)}`;
      window.open(shareUrl, "_blank");
    }
  };

  const handleFavoriteToggle = async () => {
    setFavoriteLoading(true);

    try {
      await toggleFavorite({
        carId: id,
        category: "rent",
        meta: {
          title: `${car.year} ${car.make} ${car.model}`,
          price: car.price,
          location: car.location,
          image: car.images?.[0] || "",
        },
      });
      setIsWishlisted((current) => !current);
      toast.success(
        isWishlisted ? "Removed from favorites." : "Added to favorites.",
      );
    } catch (favoriteError) {
      toast.error(
        favoriteError.response?.data?.message ||
          "Unable to update your favorites right now.",
      );
    } finally {
      setFavoriteLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background dark:bg-gray-900 flex justify-center">
      <main className="container max-w-[88%] px-4 py-8">
        <div className="flex justify-between items-center mb-4">
          <nav
            className="flex text-sm text-gray-600 dark:text-gray-400"
            aria-label="Breadcrumb"
          >
            <ol className="inline-flex items-center space-x-1 md:space-x-3">
              <li className="inline-flex items-center">
                <Link
                  to="/"
                  className="hover:text-gray-900 dark:hover:text-gray-200"
                >
                  Home
                </Link>
              </li>
              <ChevronRight className="w-4 h-4 mx-1" />
              <li className="inline-flex items-center">
                <Link
                  to="/rent"
                  className="hover:text-gray-900 dark:hover:text-gray-200"
                >
                  Rent
                </Link>
              </li>
              <ChevronRight className="w-4 h-4 mx-1" />
              <li>
                <span className="text-gray-400 dark:text-gray-500">
                  {car.make}
                </span>
              </li>
              <ChevronRight className="w-4 h-4 mx-1" />
              <li>
                <span className="text-black dark:text-gray-100 font-semibold">
                  {car.model}
                </span>
              </li>
            </ol>
          </nav>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl overflow-hidden animate-fade-in">
          <div className="p-8 space-y-12">
            <div className="flex justify-between items-center">
              <h1 className="text-5xl font-bold text-primary dark:text-gray-100">
                {car.year} {car.make} {car.model}
              </h1>
              <div className="flex space-x-4">
                <button
                  onClick={handleFavoriteToggle}
                  disabled={favoriteLoading}
                  className="text-gray-600 dark:text-gray-400 hover:text-primary dark:hover:text-primary transition duration-300 transform hover:scale-110"
                >
                  <Heart
                    className={`w-8 h-8 ${
                      isWishlisted ? "text-red-500 fill-current" : ""
                    }`}
                  />
                </button>
                <button
                  className="text-gray-600 dark:text-gray-400 hover:text-primary dark:hover:text-primary transition duration-300 transform hover:scale-110"
                  onClick={handleShare}
                >
                  <Share2 className="w-8 h-8" />
                </button>
              </div>
            </div>

            <div className="space-y-4 justify-center">
              <div
                className="flex justify-center items-center"
                style={{ width: "100%" }}
              >
                <div
                  className="relative aspect-video rounded-3xl overflow-hidden"
                  style={{ width: "calc(100% - 100px)", padding: "10px" }}
                >
                  <div className="relative w-full h-full">
                    <img
                      alt={`${car.make} ${car.model}`}
                      src={car.images[currentImageIndex]}
                      className="absolute inset-0 w-full h-full object-contain rounded-2xl"
                    />
                    {car.images.length > 1 && (
                      <>
                        <button
                          onClick={() =>
                            setCurrentImageIndex(
                              (prev) =>
                                (prev - 1 + car.images.length) %
                                car.images.length
                            )
                          }
                          className="absolute left-4 top-1/2 transform -translate-y-1/2 bg-black bg-opacity-50 text-white p-2 rounded-full hover:bg-opacity-75 transition duration-300"
                        >
                          <ArrowLeft className="w-6 h-6" />
                        </button>
                        <button
                          onClick={() =>
                            setCurrentImageIndex(
                              (prev) => (prev + 1) % car.images.length
                            )
                          }
                          className="absolute right-4 top-1/2 transform -translate-y-1/2 bg-black bg-opacity-50 text-white p-2 rounded-full hover:bg-opacity-75 transition duration-300"
                        >
                          <ArrowRight className="w-6 h-6" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex justify-center">
                <div
                  className="grid grid-cols-4 gap-4"
                  style={{ width: "80%", maxWidth: "600px" }}
                >
                  {car.images.slice(0, 4).map((image, index) => (
                    <button
                      key={index}
                      onClick={() => setCurrentImageIndex(index)}
                      className={`relative aspect-video rounded-xl overflow-hidden transition duration-300 ${
                        index === currentImageIndex
                          ? "ring-4 ring-primary dark:ring-primary-dark"
                          : "hover:opacity-75"
                      }`}
                      style={{
                        width: "calc(100% - 10px)",
                        height: "calc(100% - 10px)",
                      }}
                    >
                      <img
                        alt={`Car thumbnail ${index + 1}`}
                        src={image}
                        className="absolute inset-0 w-full h-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
              <div className="lg:col-span-2 space-y-12">
                <div className="bg-gray-50 dark:bg-gray-700 rounded-3xl p-8">
                  <h2 className="text-3xl font-bold mb-6 text-primary dark:text-gray-100">
                    Vehicle Specifications
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[
                      { label: "Make", value: car.make },
                      { label: "Model", value: car.model },
                      { label: "Year", value: car.year },
                      { label: "Location", value: car.location },
                      {
                        label: "Mileage",
                        value: `${car.mileage.toLocaleString()} miles`,
                      },
                      { label: "Engine", value: car.engine },
                      { label: "Transmission", value: car.transmission },
                      { label: "Fuel Type", value: car.fuelType },
                      { label: "Seating Capacity", value: car.seatingCapacity },
                      { label: "Exterior Color", value: car.exteriorColor },
                      { label: "Interior Color", value: car.interiorColor },
                      { label: "Car Type", value: car.carType },
                    ].map((spec, index) => (
                      <div key={index} className="flex flex-col">
                        <span className="text-sm text-gray-500 dark:text-gray-400 mb-1">
                          {spec.label}
                        </span>
                        <span className="font-medium text-lg dark:text-gray-200">
                          {spec.value}
                        </span>
                      </div>
                    ))}
                    {car.extraFeatures && (
                      <div className="mt-4">
                        <span className="text-sm text-gray-500 dark:text-gray-400 mb-1">
                          Extra Features:
                        </span>
                        <ul className="list-disc list-inside">
                          {Object.entries(car.extraFeatures)
                            .filter(([_, value]) => value)
                            .map(([key]) => (
                              <li
                                key={key}
                                className="font-medium text-lg dark:text-gray-200"
                              >
                                {key
                                  .replace(/([A-Z])/g, " $1")
                                  .replace(/^./, (str) =>
                                    str.toUpperCase()
                                  )}
                              </li>
                            ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-gray-50 dark:bg-gray-700 rounded-3xl p-8">
                  <h2 className="text-3xl font-bold mb-6 text-primary dark:text-gray-100">
                    Vehicle Condition
                  </h2>
                  <div className="space-y-6 text-lg mb-2">
                    <p className="text-gray-700 mb-4 dark:text-gray-100">
                      This {car.year} {car.make} {car.model} is in excellent
                      condition and regularly maintained. It has undergone a
                      thorough inspection and detailing process to ensure a
                      high-quality rental experience.
                    </p>
                    <ul className="list-disc list-inside text-gray-700 dark:text-gray-100">
                      <li>Last serviced: 1 month ago</li>
                      <li>Tires replaced: 6 months ago</li>
                      <li>Interior deep cleaned: Before each rental</li>
                      <li>No accident history</li>
                      <li>Non-smoking vehicle</li>
                    </ul>
                  </div>
                </div>

                <div className="bg-gray-50 dark:bg-gray-700 rounded-3xl p-8">
                  <h2 className="text-3xl font-bold mb-6 text-primary dark:text-gray-100">
                    Rental Terms
                  </h2>
                  <div className="space-y-4 dark:text-gray-100">
                    <div>
                      <h3 className="font-medium text-lg mb-2">
                        Mileage Policy
                      </h3>
                      <p className="text-gray-600 dark:text-gray-300">
                        150 miles per day included. NPR 0.25 per additional mile.
                      </p>
                    </div>
                    <div>
                      <h3 className="font-medium text-lg mb-2">Fuel Policy</h3>
                      <p className="text-gray-600 dark:text-gray-300">
                        Return with same fuel level as pickup.
                      </p>
                    </div>
                    <div>
                      <h3 className="font-medium text-lg mb-2">Insurance</h3>
                      <p className="text-gray-600 dark:text-gray-300">
                        Basic insurance included. Additional coverage available.
                      </p>
                    </div>
                    <button
                      onClick={() => setIsTermsOpen(true)}
                      className="text-primary hover:underline dark:text-white"
                    >
                      View Full Terms and Conditions
                    </button>
                  </div>
                </div>

                <div className="bg-gray-50 dark:bg-gray-700 rounded-3xl p-8">
                  <h2 className="text-2xl font-semibold mb-4">
                    Customer Reviews
                  </h2>
                  <div className="flex items-center mb-4">
                    <div className="flex items-center">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className="w-5 h-5 text-yellow-400"
                          fill="currentColor"
                        />
                      ))}
                    </div>
                    <span className="ml-2 text-gray-600">
                      4.8 out of 5 (based on 47 reviews)
                    </span>
                  </div>
                  <div className="space-y-4">
                    <div className="border-b pb-4">
                      <div className="flex items-center mb-2">
                        <div className="flex items-center">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className="w-4 h-4 text-yellow-400"
                              fill="currentColor"
                            />
                          ))}
                        </div>
                        <span className="ml-2 text-sm text-gray-600">
                          John D. - Rented for 3 days
                        </span>
                      </div>
                      <p className="text-gray-700">
                        Great car! Very clean and well-maintained. The pickup
                        and drop-off process was smooth. Would definitely rent
                        again.
                      </p>
                    </div>
                    <div className="border-b pb-4">
                      <div className="flex items-center mb-2">
                        <div className="flex items-center">
                          {[1, 2, 3, 4].map((star) => (
                            <Star
                              key={star}
                              className="w-4 h-4 text-yellow-400"
                              fill="currentColor"
                            />
                          ))}
                          <Star className="w-4 h-4 text-gray-300" />
                        </div>
                        <span className="ml-2 text-sm text-gray-600">
                          Sarah M. - Rented for 1 week
                        </span>
                      </div>
                      <p className="text-gray-700">
                        The car was comfortable for our family trip. Fuel
                        efficiency was great. Only minor issue was a slight
                        delay at pickup.
                      </p>
                    </div>
                  </div>
                  <button className="mt-4 text-blue-600 hover:underline">
                    Read all reviews
                  </button>
                </div>
              </div>

              <div className="space-y-8">
                <div className=" bg-gray-50 dark:bg-gray-700 rounded-3xl p-6">
                  <div className="flex justify-between items-center mb-6">
                    <div>
                      <p className="text-4xl font-bold">
                        NPR {rentalRates[rentalPeriod]}
                      </p>
                      <p className="text-sm text-gray-500">
                        per {rentalPeriod}
                      </p>
                    </div>
                    <div className="text-green-500 font-semibold">
                      Available
                    </div>
                  </div>

                  <button
                    onClick={toggleBreakdown}
                    className="text-lg font-bold text-primary dark:text-primary-dark underline mt-4"
                  >
                    {showBreakdown
                      ? "Hide Rental Pricing"
                      : "Show Rental Pricing"}
                  </button>
                  {showBreakdown && (
                    <div className="mt-4 text-base">
                      <p>
                        <strong>Daily Rate:</strong> NPR{" "}
                        {car.price.toLocaleString()}
                      </p>
                      <p>
                        <strong>Weekly Rate:</strong> NPR {car.price * 7}
                      </p>
                      <p>
                        <strong>Monthly Rate:</strong> NPR {car.price * 30}
                      </p>
                    </div>
                  )}
                </div>
                <div className=" bg-gray-50 dark:bg-gray-700 rounded-3xl p-6">
                  <div className="space-y-4">
                    <div>
                      <br />
                      <label className="block text-sm font-medium mb-1">
                        Rental Period
                      </label>
                      <select
                        value={rentalPeriod}
                        onChange={(e) => setRentalPeriod(e.target.value)}
                        className="w-full p-2 border rounded-md"
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                      </select>
                    </div>
                    <br />
                    <h3 className="text-lg font-semibold mb-4">
                      Book Your Rental
                    </h3>
                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Pick-up Date
                      </label>
                      <input
                        type="date"
                        value={startDate}
                        min={getTodayDate()}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full p-2 border rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Return Date
                      </label>
                      <input
                        type="date"
                        value={endDate}
                        readOnly
                        className="w-full p-2 border rounded-md bg-gray-100 cursor-not-allowed"
                      />
                      <p className="mt-2 text-sm text-gray-500">
                        Customer can rent only for{" "}
                        <span className="font-semibold">
                          {RENTAL_PERIOD_LABELS[rentalPeriod]}
                        </span>{" "}
                        in this package.
                      </p>
                    </div>

                    <div>
                      <h3 className="font-medium mb-3">Driver Preference</h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setDriverOption("with_driver")}
                          className={`rounded-2xl border p-4 text-left transition ${
                            driverOption === "with_driver"
                              ? "border-emerald-400 bg-emerald-50"
                              : "border-gray-200 bg-white hover:border-gray-300"
                          }`}
                        >
                          <p className="font-semibold text-gray-900">
                            Rent with Driver
                          </p>
                          <p className="mt-1 text-sm text-gray-500">
                            Select one of our available drivers before checkout.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDriverOption("without_driver")}
                          className={`rounded-2xl border p-4 text-left transition ${
                            driverOption === "without_driver"
                              ? "border-slate-900 bg-slate-50"
                              : "border-gray-200 bg-white hover:border-gray-300"
                          }`}
                        >
                          <p className="font-semibold text-gray-900">
                            Rent without Driver
                          </p>
                          <p className="mt-1 text-sm text-gray-500">
                            Continue directly through the standard rental checkout.
                          </p>
                        </button>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-medium mb-2">Add-ons</h3>
                      {Object.entries(addOnPrices).map(([addon, price]) => (
                        <label
                          key={addon}
                          className="flex items-center space-x-2 mb-2"
                        >
                          <input
                            type="checkbox"
                            checked={selectedAddOns[addon]}
                            onChange={() =>
                              setSelectedAddOns((prev) => ({
                                ...prev,
                                [addon]: !prev[addon],
                              }))
                            }
                            className="rounded border-gray-300"
                          />
                          <span>
                            {addon.charAt(0).toUpperCase() + addon.slice(1)} (NPR{" "}
                            {price}/day)
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="pt-4 border-t">
                      <div className="flex justify-between mb-2">
                        <span>Total Price:</span>
                        <span className="font-bold">
                          NPR {calculateTotalPrice()}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500">
                        Includes all selected add-ons
                      </p>
                    </div>

                    <div className="space-y-2">
                      <BidPanel
                        listingId={car.id}
                        mode="rent"
                        listedPrice={car.price}
                        vehicleTitle={`${car.year} ${car.make} ${car.model}`}
                        onBidStateChange={(bid) => {
                          setCurrentBid(bid);
                          setHasResolvedBidState(true);
                        }}
                      />

                      <button
                        onClick={() =>
                          handleProceedToPayment({
                            useApprovedBid: currentBidStatus === "accepted",
                          })
                        }
                        disabled={!canProceedToPayment}
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 text-white bg-black dark:bg-gray-200 dark:text-gray-800 hover:bg-primary/90 dark:hover:bg-gray-300 h-10 px-4 py-2 w-full btn-primary"
                      >
                        <DollarSign className="w-5 h-5 mr-2" />
                        {paymentActionLabel}
                      </button>
                      <Link to="/contact" className="block w-full">
                        <button className="w-full bg-gray-100 text-secondary py-2 px-4 rounded-md hover:bg-secondary/20 transition duration-300">
                          Contact Us
                        </button>
                      </Link>
                    </div>

                    <div className="pt-4 space-y-2">
                      <div className="flex items-center text-sm text-gray-600">
                        <Shield className="w-4 h-4 mr-2" />
                        <span>Free cancellation up to 24h before pickup</span>
                      </div>
                      <div className="flex items-center text-sm text-gray-600">
                        <Truck className="w-4 h-4 mr-2" />
                        <span>Free delivery within 50km</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      {isTermsOpen && (
        <TermsAndConditions
          isOpen={isTermsOpen}
          onClose={() => setIsTermsOpen(false)}
        />
      )}
    </div>
  );
}