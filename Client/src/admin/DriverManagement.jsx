import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Edit,
  Plus,
  RefreshCcw,
  Search,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import Sidebar from "./Sidebar";
import AdminAuth from "./AdminAuth";
import API_BASE_URL from "../config/apiConfig";

const emptyForm = {
  name: "",
  age: "",
  experience: "",
  language: "",
  rating: "",
  extraCharge: "",
  availabilityStatus: "available",
  photoUrl: "",
  bio: "",
};

function DriverManagement() {
  const [drivers, setDrivers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState(null);
  const [formData, setFormData] = useState(emptyForm);

  const fetchDrivers = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_BASE_URL}/api/drivers/admin/all`);
      setDrivers(response.data?.drivers || []);
    } catch (error) {
      console.error("Error fetching drivers:", error);
      alert(
        error.response?.data?.message ||
          "Unable to fetch drivers. Please make sure the backend server is running on port 3001.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDrivers();
  }, []);

  const filteredDrivers = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return drivers;
    }

    return drivers.filter((driver) =>
      [
        driver.name,
        driver.availabilityStatus,
        ...(driver.language || []),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [drivers, search]);

  const openCreateModal = () => {
    setEditingDriver(null);
    setFormData(emptyForm);
    setShowModal(true);
  };

  const openEditModal = (driver) => {
    setEditingDriver(driver);
    setFormData({
      name: driver.name || "",
      age: String(driver.age || ""),
      experience: String(driver.experience || ""),
      language: Array.isArray(driver.language) ? driver.language.join(", ") : "",
      rating: String(driver.rating || ""),
      extraCharge: String(driver.extraCharge || ""),
      availabilityStatus: driver.availabilityStatus || "available",
      photoUrl: driver.photoUrl || "",
      bio: driver.bio || "",
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingDriver(null);
    setFormData(emptyForm);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);

      if (editingDriver?._id) {
        await axios.put(
          `${API_BASE_URL}/api/drivers/${editingDriver._id}`,
          formData,
        );
      } else {
        await axios.post(`${API_BASE_URL}/api/drivers`, formData);
      }

      await fetchDrivers();
      closeModal();
    } catch (error) {
      console.error("Error saving driver:", error);
      alert(
        error.response?.data?.message ||
          "Unable to save driver. Please make sure the backend server is running on port 3001.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (driverId) => {
    if (!window.confirm("Are you sure you want to delete this driver?")) {
      return;
    }

    try {
      await axios.delete(`${API_BASE_URL}/api/drivers/${driverId}`);
      await fetchDrivers();
    } catch (error) {
      console.error("Error deleting driver:", error);
      alert(error.response?.data?.message || "Unable to delete driver.");
    }
  };

  return (
    <div className="flex h-screen">
      <Sidebar />

      <div className="flex-1 overflow-y-auto bg-slate-50 p-6">
        <div className="mb-6 flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.28em] text-slate-500">
              Driver Admin
            </p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              Driver Management
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Add more than 5 drivers here. The customer rental page will still show up to 5 available drivers at a time.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={fetchDrivers}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <RefreshCcw className="h-4 w-4" />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Add Driver
            </button>
          </div>
        </div>

        <div className="mb-6 rounded-3xl bg-white p-4 shadow-sm">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, language, or availability"
              className="w-full rounded-2xl border border-slate-200 py-3 pl-11 pr-4 text-sm outline-none transition focus:border-slate-400"
            />
          </div>
        </div>

        {loading ? (
          <div className="rounded-3xl bg-white p-12 text-center shadow-sm">
            Loading drivers...
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {filteredDrivers.map((driver) => (
              <div
                key={driver._id}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start gap-4">
                  <img
                    src={driver.photoUrl}
                    alt={driver.name}
                    className="h-20 w-20 rounded-2xl object-cover"
                  />
                  <div className="flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-semibold text-slate-900">
                          {driver.name}
                        </h2>
                        <p className="text-sm text-slate-500">
                          {driver.age} years • {driver.experience} yrs exp
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          driver.availabilityStatus === "available"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {driver.availabilityStatus}
                      </span>
                    </div>

                    <p className="mt-3 text-sm text-slate-600">
                      Languages: {(driver.language || []).join(", ")}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      Rating: {driver.rating} / 5
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      Extra Charge: NPR {Number(driver.extraCharge || 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                {driver.bio ? (
                  <p className="mt-4 text-sm leading-6 text-slate-600">{driver.bio}</p>
                ) : null}

                <div className="mt-5 flex gap-3">
                  <button
                    type="button"
                    onClick={() => openEditModal(driver)}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    <Edit className="h-4 w-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(driver._id)}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && filteredDrivers.length === 0 ? (
          <div className="mt-6 rounded-3xl bg-white p-12 text-center shadow-sm">
            <UserRound className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-4 text-slate-700">No drivers found for this search.</p>
          </div>
        ) : null}

        {showModal ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">
                    {editingDriver ? "Edit Driver" : "Add New Driver"}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Maintain your driver pool here. You can add 5, 10, or more drivers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-full border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
                <input
                  type="text"
                  placeholder="Driver Name"
                  value={formData.name}
                  onChange={(event) =>
                    setFormData({ ...formData, name: event.target.value })
                  }
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400"
                  required
                />
                <input
                  type="number"
                  min="18"
                  placeholder="Age"
                  value={formData.age}
                  onChange={(event) =>
                    setFormData({ ...formData, age: event.target.value })
                  }
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400"
                  required
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Experience in years"
                  value={formData.experience}
                  onChange={(event) =>
                    setFormData({ ...formData, experience: event.target.value })
                  }
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400"
                  required
                />
                <input
                  type="number"
                  min="0"
                  max="5"
                  step="0.1"
                  placeholder="Rating"
                  value={formData.rating}
                  onChange={(event) =>
                    setFormData({ ...formData, rating: event.target.value })
                  }
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400"
                  required
                />
                <input
                  type="text"
                  placeholder="Languages, comma separated"
                  value={formData.language}
                  onChange={(event) =>
                    setFormData({ ...formData, language: event.target.value })
                  }
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400 md:col-span-2"
                  required
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Extra charge"
                  value={formData.extraCharge}
                  onChange={(event) =>
                    setFormData({ ...formData, extraCharge: event.target.value })
                  }
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400"
                  required
                />
                <select
                  value={formData.availabilityStatus}
                  onChange={(event) =>
                    setFormData({
                      ...formData,
                      availabilityStatus: event.target.value,
                    })
                  }
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400"
                >
                  <option value="available">Available</option>
                  <option value="unavailable">Unavailable</option>
                </select>
                <input
                  type="url"
                  placeholder="Photo URL"
                  value={formData.photoUrl}
                  onChange={(event) =>
                    setFormData({ ...formData, photoUrl: event.target.value })
                  }
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400 md:col-span-2"
                  required
                />
                <textarea
                  placeholder="Short bio"
                  value={formData.bio}
                  onChange={(event) =>
                    setFormData({ ...formData, bio: event.target.value })
                  }
                  className="min-h-[120px] rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400 md:col-span-2"
                />

                <div className="flex gap-3 md:col-span-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="flex-1 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {saving ? "Saving..." : editingDriver ? "Update Driver" : "Create Driver"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default AdminAuth(DriverManagement);
