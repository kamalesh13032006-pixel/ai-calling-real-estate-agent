"""
ACMA Real Estate Company — AI Voice Calling Agent with RAG (Streamlit Edition)

Streamlit Cloud Main file path: streamlit_app.py

Run locally:
    pip install -r requirements.txt
    streamlit run streamlit_app.py

Deploy on Streamlit Cloud:
    1. Push this repository (including streamlit_app.py and requirements.txt) to GitHub.
    2. Set Main file path to: streamlit_app.py
    3. Add optional keys in App Settings -> Secrets (see .streamlit/secrets.toml.example).
"""

from __future__ import annotations

import csv
import hashlib
import hmac
import html
import io
import json
import os
import re
import secrets
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import pandas as pd
import requests
import streamlit as st

try:
    from pypdf import PdfReader
except Exception:
    PdfReader = None

# ---------------------------------------------------------------------------
# Page Config & ACMA Architectural Styling
# ---------------------------------------------------------------------------
st.set_page_config(
    page_title="ACMA Real Estate Company — AI Voice Agent",
    page_icon="🏛️",
    layout="wide",
    initial_sidebar_state="expanded",
)

ACMA_CSS = """
<style>
@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');

:root {
  --obsidian: #0D1F23;
  --obsidian-soft: #142C32;
  --canvas: #F4F3EF;
  --surface: #FFFFFF;
  --hairline: #E4E1D9;
  --brass: #B89253;
  --emerald: #0F766E;
}

html, body, [class*="css"] {
  font-family: 'Plus Jakarta Sans', -apple-system, sans-serif;
  color: #0D1F23;
}

.stApp {
  background-color: #F4F3EF;
}

section[data-testid="stSidebar"] {
  background-color: #0D1F23 !important;
  border-right: 1px solid rgba(255, 255, 255, 0.08);
}
section[data-testid="stSidebar"] * {
  color: #E2EAEB !important;
}
section[data-testid="stSidebar"] .stRadio > div {
  gap: 0.25rem;
}
section[data-testid="stSidebar"] .stRadio label {
  border-radius: 8px;
  padding: 0.45rem 0.7rem;
  transition: background 0.15s ease;
}
section[data-testid="stSidebar"] .stRadio label:hover {
  background: rgba(255, 255, 255, 0.07);
}
section[data-testid="stSidebar"] .stButton > button {
  background: rgba(255, 255, 255, 0.07) !important;
  border: 1px solid rgba(255, 255, 255, 0.16) !important;
  color: #FAF8F4 !important;
  border-radius: 8px;
}

h1, h2, .acma-display {
  font-family: 'Fraunces', Georgia, serif !important;
  letter-spacing: -0.02em;
  color: #0D1F23;
}

.acma-hero {
  background: linear-gradient(108deg, #0A181B 0%, #102B31 60%, #193D43 100%);
  border-radius: 16px;
  padding: 2.2rem 2.4rem;
  color: #FAF8F4;
  border: 1px solid rgba(184, 146, 83, 0.28);
  margin-bottom: 1.5rem;
}
.acma-hero-kicker {
  color: #DFBE82;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  margin-bottom: 0.5rem;
}
.acma-hero-title {
  font-family: 'Fraunces', Georgia, serif;
  font-size: 2.15rem;
  font-weight: 500;
  line-height: 1.15;
  color: #FAF8F4;
  margin: 0 0 0.65rem 0;
}
.acma-hero-sub {
  color: #D2DCDF;
  font-size: 0.95rem;
  line-height: 1.55;
  max-width: 680px;
  margin: 0;
}

.acma-card {
  background: #FFFFFF;
  border: 1px solid #E4E1D9;
  border-radius: 12px;
  padding: 1.25rem 1.35rem;
  box-shadow: 0 1px 2px rgba(13, 31, 35, 0.035);
}

.acma-kpi-label {
  font-size: 0.75rem;
  color: #64748B;
  font-weight: 500;
  margin: 0;
}
.acma-kpi-value {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 1.85rem;
  font-weight: 600;
  color: #0D1F23;
  margin: 0.25rem 0;
  font-variant-numeric: tabular-nums;
}
.acma-kpi-note {
  font-size: 0.75rem;
  color: #0F766E;
  margin: 0;
}

.acma-msg-agent {
  background: #FFFFFF;
  border: 1px solid #E4E1D9;
  border-radius: 14px 14px 14px 4px;
  padding: 0.85rem 1rem;
  margin-bottom: 0.6rem;
  max-width: 86%;
}
.acma-msg-customer {
  background: #0D1F23;
  color: #FAF8F4;
  border-radius: 14px 14px 4px 14px;
  padding: 0.85rem 1rem;
  margin-bottom: 0.6rem;
  margin-left: auto;
  max-width: 86%;
}
.acma-msg-meta {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.68rem;
  opacity: 0.68;
  margin-top: 0.35rem;
}
.acma-notice {
  background: #FFFBEB;
  border: 1px solid #FDE68A;
  color: #92400E;
  border-radius: 8px;
  padding: 0.65rem 0.9rem;
  font-size: 0.82rem;
  margin-bottom: 0.6rem;
}

div[data-testid="stButton"] > button[kind="primary"] {
  background-color: #0F766E !important;
  border-color: #0F766E !important;
  color: #FFFFFF !important;
  border-radius: 8px;
  font-weight: 600;
}
div[data-testid="stButton"] > button[kind="primary"]:hover {
  background-color: #0D645D !important;
  border-color: #0D645D !important;
}
</style>
"""
st.markdown(ACMA_CSS, unsafe_allow_html=True)

# ---------------------------------------------------------------------------
# Secrets & Configuration Helpers
# ---------------------------------------------------------------------------
def get_secret(key: str, default: str = "") -> str:
    try:
        if key in st.secrets:
            return str(st.secrets[key]).strip()
    except Exception:
        pass
    return os.getenv(key, default).strip()


ALLOWED_SLOTS = ["10:00", "11:00", "12:00", "14:00", "15:00", "16:00", "17:00"]
DATA_DIR = Path(__file__).resolve().parent / "data"
STORE_FILE = DATA_DIR / "streamlit_store.json"
STOP_WORDS = {
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "have",
    "has", "will", "your", "our", "their", "about", "into", "near", "only",
    "per", "all", "can", "not", "but", "you", "they", "been", "more", "also",
    "any", "may", "such", "when", "who", "what", "where", "which", "how",
}


def upcoming_date(offset_days: int) -> str:
    return (datetime.now() + timedelta(days=offset_days)).strftime("%Y-%m-%d")


def format_indian_price(lakhs: float) -> str:
    if lakhs >= 100:
        cr = lakhs / 100
        return f"₹{cr:.2f}".rstrip("0").rstrip(".") + " Cr"
    return f"₹{lakhs:.1f}".rstrip("0").rstrip(".") + " Lakhs"


def make_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(4)}"


def extract_keywords(text: str) -> list[str]:
    tokens = re.sub(r"[^a-z0-9\s₹]", " ", text.lower()).split()
    return sorted({t for t in tokens if len(t) >= 2 and t not in STOP_WORDS})


def build_property_chunk(p: dict[str, Any]) -> str:
    amenities = ", ".join(p.get("amenities", []))
    return "\n".join([
        f"Property: {p['property_name']} (ID: {p['id']})",
        f"Location: {p['location']}, {p['city']}",
        f"Type: {str(p['bedrooms']) + 'BHK ' if p.get('bedrooms', 0) > 0 else ''}{p['property_type']}",
        f"Price: {p['price_display']} ({p['price_lakhs']} lakhs INR)",
        f"Configuration: {p.get('bedrooms', 0)} bedrooms, {p.get('bathrooms', 0)} bathrooms, {p.get('area_sqft', 0)} sq ft",
        f"Possession: {p.get('possession', 'Ready to Move')}",
        f"RERA ID: {p.get('rera_id', 'Pending')}",
        f"Availability Status: {p.get('availability_status', 'Available')}",
        f"Amenities: {amenities}",
        f"Description: {p.get('description', '')}",
    ])


# ---------------------------------------------------------------------------
# Seed Data & Persistence
# ---------------------------------------------------------------------------
def create_seed_state() -> dict[str, Any]:
    now = datetime.now().isoformat(timespec="seconds")
    company = get_secret("COMPANY_NAME", "ACMA Real Estate Company")

    properties = [
        {
            "id": "prop_omr_heights",
            "property_name": "Emerald Bay Residences",
            "location": "OMR Sholinganallur",
            "city": "Chennai",
            "price_lakhs": 58,
            "price_display": "₹58 Lakhs",
            "property_type": "Apartment",
            "bedrooms": 2,
            "bathrooms": 2,
            "area_sqft": 1180,
            "amenities": ["Covered car parking", "Swimming pool", "Fitness center", "24/7 security", "Power backup", "EV charging bay"],
            "description": "Ready-to-move 2BHK apartment located 800 metres from Sholinganallur IT Corridor on OMR, Chennai.",
            "availability_status": "Available",
            "possession": "Ready to Move",
            "rera_id": "TN/29/Building/0214/2025",
            "created_at": now,
        },
        {
            "id": "prop_velachery_crest",
            "property_name": "Velachery Crest Enclave",
            "location": "Velachery",
            "city": "Chennai",
            "price_lakhs": 62,
            "price_display": "₹62 Lakhs",
            "property_type": "Apartment",
            "bedrooms": 2,
            "bathrooms": 2,
            "area_sqft": 1245,
            "amenities": ["Covered parking", "Rooftop gym", "Clubhouse", "Rainwater harvesting", "CCTV surveillance", "Intercom"],
            "description": "Sunlit 2BHK corner apartment in Velachery near Vijayanagar Bus Terminus and Phoenix Marketcity.",
            "availability_status": "Available",
            "possession": "Ready to Move",
            "rera_id": "TN/29/Building/0391/2025",
            "created_at": now,
        },
        {
            "id": "prop_adyar_courtyard",
            "property_name": "The Banyan Courtyard",
            "location": "Adyar",
            "city": "Chennai",
            "price_lakhs": 285,
            "price_display": "₹2.85 Cr",
            "property_type": "Villa",
            "bedrooms": 4,
            "bathrooms": 4,
            "area_sqft": 3250,
            "amenities": ["Private plunge pool", "Two covered car bays", "Solar rooftop ready", "Private garden", "Home automation"],
            "description": "Boutique 4BHK contemporary villa in a quiet tree-lined lane in Adyar, Chennai.",
            "availability_status": "Limited",
            "possession": "December 2026",
            "rera_id": "TN/29/Building/0502/2025",
            "created_at": now,
        },
        {
            "id": "prop_ecr_palms",
            "property_name": "Shoreline Palm Villas",
            "location": "East Coast Road (ECR)",
            "city": "Chennai",
            "price_lakhs": 340,
            "price_display": "₹3.4 Cr",
            "property_type": "Villa",
            "bedrooms": 4,
            "bathrooms": 5,
            "area_sqft": 3900,
            "amenities": ["Private beach access", "Open coastal verandah", "Private pool", "Gated security", "Jogging track"],
            "description": "Minimalist coastal 4BHK villa situated 400 metres from the shoreline on ECR near Injambakkam.",
            "availability_status": "Available",
            "possession": "March 2027",
            "rera_id": "TN/29/Building/0618/2025",
            "created_at": now,
        },
        {
            "id": "prop_whitefield_sky",
            "property_name": "Skyline Terrace Suites",
            "location": "Whitefield",
            "city": "Bengaluru",
            "price_lakhs": 145,
            "price_display": "₹1.45 Cr",
            "property_type": "Penthouse",
            "bedrooms": 3,
            "bathrooms": 3,
            "area_sqft": 2380,
            "amenities": ["Private rooftop terrace", "Sky lounge", "Co-working deck", "Infinity pool", "EV fast chargers"],
            "description": "Upscale 3BHK sky-terrace penthouse near ITPL Whitefield, Bengaluru with metro connectivity 1.2 km away.",
            "availability_status": "Available",
            "possession": "Ready to Move",
            "rera_id": "PRM/KA/RERA/1251/446/2025",
            "created_at": now,
        },
        {
            "id": "prop_porur_greens",
            "property_name": "Porur Park Apartments",
            "location": "Porur",
            "city": "Chennai",
            "price_lakhs": 78,
            "price_display": "₹78 Lakhs",
            "property_type": "Apartment",
            "bedrooms": 3,
            "bathrooms": 2,
            "area_sqft": 1460,
            "amenities": ["Covered car parking", "Senior citizen park", "Multipurpose hall", "Power backup", "24/7 security"],
            "description": "Spacious 3BHK family apartment close to DLF IT Park in Porur, Chennai.",
            "availability_status": "Available",
            "possession": "Ready to Move",
            "rera_id": "TN/29/Building/0744/2025",
            "created_at": now,
        },
        {
            "id": "prop_sarjapur_plot",
            "property_name": "Sarjapur Meridian Plots",
            "location": "Sarjapur Road",
            "city": "Bengaluru",
            "price_lakhs": 92,
            "price_display": "₹92 Lakhs",
            "property_type": "Plot",
            "bedrooms": 0,
            "bathrooms": 0,
            "area_sqft": 1500,
            "amenities": ["Gated boundary wall", "Underground cabling", "Concrete internal roads", "Stormwater drainage"],
            "description": "BMRDA-approved 30x50 sq ft residential villa plot in a gated enclave off Sarjapur Road, Bengaluru.",
            "availability_status": "Available",
            "possession": "Immediate Registration",
            "rera_id": "PRM/KA/RERA/1251/308/2025",
            "created_at": now,
        },
    ]

    customers = [
        {
            "id": "cust_karthik",
            "name": "Karthik Subramanian",
            "phone_number": "+91 98401 44218",
            "preferred_location": "Chennai (OMR / Velachery)",
            "budget_lakhs": 60,
            "budget_display": "₹60 Lakhs",
            "property_type": "Apartment",
            "bedrooms": 2,
            "intent": "Buy",
            "preferred_visit_date": upcoming_date(2),
            "outbound_consent": True,
            "dnd_opted_out": False,
        },
        {
            "id": "cust_ananya",
            "name": "Ananya Rao",
            "phone_number": "+91 98805 71204",
            "preferred_location": "Whitefield, Bengaluru",
            "budget_lakhs": 150,
            "budget_display": "₹1.5 Cr",
            "property_type": "Penthouse",
            "bedrooms": 3,
            "intent": "Buy",
            "preferred_visit_date": upcoming_date(3),
            "outbound_consent": True,
            "dnd_opted_out": False,
        },
        {
            "id": "cust_prakash",
            "name": "Prakash Menon",
            "phone_number": "+91 99402 18390",
            "preferred_location": "Adyar / ECR, Chennai",
            "budget_lakhs": 320,
            "budget_display": "₹3.2 Cr",
            "property_type": "Villa",
            "bedrooms": 4,
            "intent": "Buy",
            "preferred_visit_date": upcoming_date(4),
            "outbound_consent": True,
            "dnd_opted_out": False,
        },
        {
            "id": "cust_divya",
            "name": "Divya Venkatesh",
            "phone_number": "+91 98409 80511",
            "preferred_location": "Anna Nagar, Chennai",
            "budget_lakhs": 120,
            "budget_display": "₹1.2 Cr",
            "property_type": "Apartment",
            "bedrooms": 3,
            "intent": "Buy",
            "preferred_visit_date": "",
            "outbound_consent": False,
            "dnd_opted_out": True,
        },
    ]

    leads = [
        {
            "id": "lead_1",
            "customer_id": "cust_karthik",
            "lead_category": "Hot Lead",
            "interest_level": "High",
            "follow_up_status": "Visit Scheduled",
            "summary": "Looking for a ready-to-move 2BHK in Chennai around ₹60 Lakhs. Site visit confirmed for Emerald Bay Residences.",
            "assigned_agent": "Priya Nair",
        },
        {
            "id": "lead_2",
            "customer_id": "cust_ananya",
            "lead_category": "Hot Lead",
            "interest_level": "High",
            "follow_up_status": "Visit Scheduled",
            "summary": "Interested in Skyline Terrace Suites 3BHK penthouse in Whitefield (₹1.45 Cr).",
            "assigned_agent": "Vikram Shetty",
        },
        {
            "id": "lead_3",
            "customer_id": "cust_prakash",
            "lead_category": "Warm Lead",
            "interest_level": "High",
            "follow_up_status": "Handoff Pending",
            "summary": "Comparing Adyar and ECR villas. Requested senior human advisor for NRI payment milestones.",
            "assigned_agent": "Arjun Sundaram",
        },
        {
            "id": "lead_4",
            "customer_id": "cust_divya",
            "lead_category": "Cold Lead",
            "interest_level": "Low",
            "follow_up_status": "Opted Out",
            "summary": "Opted out of outbound calling list under TRAI DND policy.",
            "assigned_agent": "Compliance Desk",
        },
    ]

    calls = [
        {
            "id": "call_101",
            "customer_id": "cust_karthik",
            "customer_name": "Karthik Subramanian",
            "phone_number": "+91 98401 44218",
            "call_type": "Inbound",
            "call_status": "Completed",
            "call_duration_sec": 194,
            "recording_notice_given": True,
            "consent_verified": True,
            "lead_category": "Hot Lead",
            "summary": "Customer asked for a 2BHK apartment in Chennai around ₹60 Lakhs. AI matched Emerald Bay Residences (₹58L) and scheduled a site visit.",
            "created_at": now,
            "transcript": [
                {"role": "agent", "text": f"Hello! Welcome to {company}. I am Maya, your AI property assistant. Please note this call may be recorded for quality assurance. How can I help you today?", "timestamp": "10:12:04"},
                {"role": "customer", "text": "I am looking for a 2BHK apartment in Chennai around 60 lakhs.", "timestamp": "10:12:14"},
                {"role": "agent", "text": "I found Emerald Bay Residences in OMR Sholinganallur priced at ₹58 Lakhs (2BHK, 1,180 sq ft, ready to move) and Velachery Crest Enclave at ₹62 Lakhs. Would you like to book a site visit?", "timestamp": "10:12:22"},
                {"role": "customer", "text": "Yes, Emerald Bay sounds great. Let us book 11:00 AM.", "timestamp": "10:12:41"},
            ],
        },
        {
            "id": "call_102",
            "customer_id": "cust_prakash",
            "customer_name": "Prakash Menon",
            "phone_number": "+91 99402 18390",
            "call_type": "Inbound",
            "call_status": "Escalated",
            "call_duration_sec": 228,
            "recording_notice_given": True,
            "consent_verified": True,
            "lead_category": "Warm Lead",
            "summary": "Buyer compared Adyar and ECR 4BHK villas. Escalated to luxury desk for NRI payment structuring.",
            "created_at": now,
            "transcript": [
                {"role": "agent", "text": f"Hello! Welcome to {company}. How can I assist you today?", "timestamp": "16:05:11"},
                {"role": "customer", "text": "I want to compare your 4BHK villas and speak to a human about NRI payment terms.", "timestamp": "16:05:24"},
                {"role": "handoff", "text": "Escalated to Arjun Sundaram (Luxury Team) — NRI documentation inquiry.", "timestamp": "16:05:31"},
            ],
        },
    ]

    appointments = [
        {
            "id": "apt_201",
            "customer_id": "cust_karthik",
            "customer_name": "Karthik Subramanian",
            "phone_number": "+91 98401 44218",
            "property_id": "prop_omr_heights",
            "property_name": "Emerald Bay Residences",
            "location": "OMR Sholinganallur, Chennai",
            "appointment_date": upcoming_date(2),
            "appointment_time": "11:00",
            "appointment_status": "Scheduled",
            "notes": "East-facing 2BHK model unit walkthrough.",
        },
        {
            "id": "apt_202",
            "customer_id": "cust_ananya",
            "customer_name": "Ananya Rao",
            "phone_number": "+91 98805 71204",
            "property_id": "prop_whitefield_sky",
            "property_name": "Skyline Terrace Suites",
            "location": "Whitefield, Bengaluru",
            "appointment_date": upcoming_date(3),
            "appointment_time": "15:00",
            "appointment_status": "Scheduled",
            "notes": "Penthouse terrace tour with EV charging bay inspection.",
        },
    ]

    faq_text = (
        f"{company} — Financing, Policies & Site Visit Guide\n\n"
        "Home Loan Partners:\n"
        f"All RERA-registered {company} projects are pre-approved for home loans through HDFC Bank, SBI, ICICI Bank, and Axis Bank. "
        "Loan tenure extends up to 30 years subject to borrower eligibility.\n\n"
        "Site Visit Hours:\n"
        "Guided site visits run daily from 09:30 AM to 06:00 PM IST. Available slots are 10:00, 11:00, 12:00, 14:00, 15:00, 16:00, and 17:00.\n\n"
        "Privacy & TRAI Compliance:\n"
        f"{company} respects Indian telecom regulations (TRAI) and DND preferences. Outbound calls require explicit consent within "
        "09:00 to 21:00 IST. Callers may opt out anytime."
    )

    documents = [
        {
            "id": "doc_inventory",
            "filename": "properties_inventory.csv",
            "file_type": "inventory",
            "chunk_count": len(properties),
            "size_bytes": sum(len(build_property_chunk(p)) for p in properties),
            "uploaded_at": now[:10],
            "preview": "Live property inventory automatically synced with RAG index.",
        },
        {
            "id": "doc_faq",
            "filename": "acma_real_estate_faq.txt",
            "file_type": "txt",
            "chunk_count": len(faq_text.split("\n\n")),
            "size_bytes": len(faq_text.encode("utf-8")),
            "uploaded_at": now[:10],
            "preview": "Loan partners, site visit hours, booking terms, and TRAI/DND policies.",
        },
    ]

    chunks = [
        {
            "id": f"chunk_{p['id']}",
            "document_id": "doc_inventory",
            "document_name": "properties_inventory.csv",
            "property_id": p["id"],
            "content": build_property_chunk(p),
            "keywords": extract_keywords(build_property_chunk(p)),
        }
        for p in properties
    ] + [
        {
            "id": f"chunk_faq_{i}",
            "document_id": "doc_faq",
            "document_name": "acma_real_estate_faq.txt",
            "property_id": None,
            "content": part.strip(),
            "keywords": extract_keywords(part),
        }
        for i, part in enumerate(faq_text.split("\n\n"))
        if part.strip()
    ]

    settings = {
        "company_name": company,
        "agent_name": "Maya",
        "calling_window_start": get_secret("CALLING_WINDOW_START", "09:00"),
        "calling_window_end": get_secret("CALLING_WINDOW_END", "21:00"),
        "recording_notice_enabled": True,
        "recording_notice_script": "Please note this call may be recorded for quality assurance and follow-up scheduling.",
        "require_outbound_consent": True,
        "strict_rag_grounding": True,
        "escalation_phone": "+91 44 2815 4400",
    }

    return {
        "properties": properties,
        "customers": customers,
        "leads": leads,
        "calls": calls,
        "appointments": appointments,
        "documents": documents,
        "chunks": chunks,
        "settings": settings,
        "users": [],
    }


def load_store() -> dict[str, Any]:
    if "acma_store" in st.session_state:
        return st.session_state["acma_store"]
    try:
        if STORE_FILE.exists():
            data = json.loads(STORE_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict) and "properties" in data:
                data.setdefault("users", [])
                st.session_state["acma_store"] = data
                return data
    except Exception:
        pass
    seed = create_seed_state()
    st.session_state["acma_store"] = seed
    save_store(seed)
    return seed


def save_store(state: dict[str, Any]) -> None:
    st.session_state["acma_store"] = state
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        tmp = STORE_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(state, indent=2), encoding="utf-8")
        tmp.replace(STORE_FILE)
    except Exception:
        pass


def sync_property_chunks(state: dict[str, Any]) -> None:
    non_inv = [c for c in state["chunks"] if c["document_id"] != "doc_inventory"]
    inv_chunks = [
        {
            "id": f"chunk_{p['id']}",
            "document_id": "doc_inventory",
            "document_name": "properties_inventory.csv",
            "property_id": p["id"],
            "content": build_property_chunk(p),
            "keywords": extract_keywords(build_property_chunk(p)),
        }
        for p in state["properties"]
    ]
    state["chunks"] = inv_chunks + non_inv
    for doc in state["documents"]:
        if doc["id"] == "doc_inventory":
            doc["chunk_count"] = len(inv_chunks)
            doc["size_bytes"] = sum(len(c["content"].encode("utf-8")) for c in inv_chunks)
            doc["uploaded_at"] = datetime.now().strftime("%Y-%m-%d")
    save_store(state)


# ---------------------------------------------------------------------------
# Secure Account Authentication (salted scrypt + constant-time compare)
# ---------------------------------------------------------------------------
def hash_password(password: str) -> tuple[str, str]:
    salt = secrets.token_bytes(16).hex()
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1)
    return dk.hex(), salt


def verify_password(password: str, expected_hex: str, salt_hex: str) -> bool:
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt_hex.encode("utf-8"), n=16384, r=8, p=1)
    return hmac.compare_digest(dk.hex(), expected_hex)


# ---------------------------------------------------------------------------
# RAG Chunking & Retrieval
# ---------------------------------------------------------------------------
def split_text_chunks(text: str, chunk_size: int = 750, overlap: int = 120) -> list[str]:
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", text.replace("\r\n", "\n")) if p.strip()]
    chunks: list[str] = []
    buf = ""
    for para in paragraphs:
        if len(para) > chunk_size:
            if buf:
                chunks.append(buf.strip())
                buf = ""
            start = 0
            while start < len(para):
                end = min(start + chunk_size, len(para))
                chunks.append(para[start:end].strip())
                if end >= len(para):
                    break
                start = max(start + 1, end - overlap)
            continue
        if len(buf) + len(para) + 2 <= chunk_size:
            buf = f"{buf}\n\n{para}" if buf else para
        else:
            if buf:
                chunks.append(buf.strip())
            buf = para
    if buf.strip():
        chunks.append(buf.strip())
    return chunks


def parse_csv_chunks(csv_text: str) -> list[str]:
    reader = csv.DictReader(io.StringIO(csv_text))
    rows = []
    for row in reader:
        lines = [f"{k}: {v}" for k, v in row.items() if k and v]
        if lines:
            rows.append("\n".join(lines))
    return rows or split_text_chunks(csv_text)


def retrieve_chunks(query: str, state: dict[str, Any], top_k: int = 4) -> list[dict[str, Any]]:
    ql = query.lower()
    qkw = extract_keywords(query)
    prop_map = {p["id"]: p for p in state["properties"]}

    budget_lakhs = None
    cr_m = re.search(r"(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)", ql)
    lk_m = re.search(r"(\d+(?:\.\d+)?)\s*(?:l|lakh|lakhs|lac|lacs)", ql)
    if cr_m:
        budget_lakhs = float(cr_m.group(1)) * 100
    elif lk_m:
        budget_lakhs = float(lk_m.group(1))

    bhk_m = re.search(r"(\d)\s*(?:bhk|bed|bedroom|bedrooms)", ql)
    target_bhk = int(bhk_m.group(1)) if bhk_m else None

    scored = []
    for ch in state["chunks"]:
        cl = ch["content"].lower()
        hits = sum(1.25 if kw in ch["keywords"] else 0.7 for kw in qkw if kw in cl)
        lex = min(1.0, hits / max(2.2, len(qkw) * 0.9)) if qkw else 0.2
        boost = 0.0
        pid = ch.get("property_id")
        if pid and pid in prop_map:
            prop = prop_map[pid]
            if target_bhk is not None and prop["bedrooms"] == target_bhk:
                boost += 0.28
            if budget_lakhs is not None:
                ratio = abs(prop["price_lakhs"] - budget_lakhs) / max(budget_lakhs, 1)
                if ratio <= 0.15:
                    boost += 0.30
                elif ratio <= 0.35:
                    boost += 0.12
            if prop["city"].lower() in ql:
                boost += 0.22
            if prop["location"].lower().split()[0] in ql:
                boost += 0.22
            if prop["property_type"].lower() in ql:
                boost += 0.18
        score = max(0.0, min(0.99, lex * 0.65 + boost))
        scored.append({**ch, "score": round(score, 3)})

    scored.sort(key=lambda x: x["score"], reverse=True)
    return [c for i, c in enumerate(scored[:top_k]) if i < 2 or c["score"] >= 0.12]


# ---------------------------------------------------------------------------
# Appointment Availability Verification
# ---------------------------------------------------------------------------
def is_slot_booked(state: dict[str, Any], property_id: str, date_str: str, time_str: str) -> bool:
    return any(
        a["property_id"] == property_id
        and a["appointment_date"] == date_str
        and a["appointment_time"] == time_str
        and a["appointment_status"] in {"Scheduled", "Pending"}
        for a in state["appointments"]
    )


# ---------------------------------------------------------------------------
# LLM Response (Groq Llama / Optional ElevenLabs TTS)
# ---------------------------------------------------------------------------
def call_groq_agent(
    user_message: str,
    retrieved: list[dict[str, Any]],
    history: list[dict[str, Any]],
    settings: dict[str, Any],
) -> tuple[str, str]:
    groq_key = get_secret("GROQ_API_KEY")
    model = get_secret("GROQ_MODEL", "llama-3.3-70b-versatile")

    rag_context = "\n\n".join(
        f"[Source {i + 1}: {c['document_name']} | Relevance {int(c['score'] * 100)}%]\n{c['content']}"
        for i, c in enumerate(retrieved)
    ) or "No matching property documents retrieved."

    system_prompt = (
        f"You are {settings['agent_name']}, a warm, professional real estate AI calling assistant for "
        f"{settings['company_name']}. Answer property details, prices, amenities, and availability STRICTLY "
        "from the Retrieved Company Knowledge below. Never invent facts. Keep answers natural and concise "
        "(2-4 sentences). Never claim an appointment is booked until the database confirms it. "
        "If the caller requests a human or complex NRI/legal terms, offer to transfer to a human advisor.\n\n"
        f"RETRIEVED COMPANY KNOWLEDGE:\n{rag_context}"
    )

    if groq_key:
        messages = [{"role": "system", "content": system_prompt}]
        for m in history[-8:]:
            if m["role"] in {"agent", "customer"}:
                messages.append({
                    "role": "assistant" if m["role"] == "agent" else "user",
                    "content": m["text"],
                })
        messages.append({"role": "user", "content": user_message})
        resp = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {groq_key}",
                "Content-Type": "application/json",
            },
            json={"model": model, "messages": messages, "temperature": 0.25, "max_tokens": 280},
            timeout=25,
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"].strip(), f"Groq ({model})"

    if any(k in user_message.lower() for k in ["human", "manager", "nri", "legal", "complaint", "advisor"]):
        return (
            f"Certainly — I am escalating your call to a senior human advisor at {settings['escalation_phone']} "
            "and attaching our conversation notes. (Add GROQ_API_KEY in Streamlit Secrets for full live LLM dialogue.)",
            "RAG Retrieval Only",
        )
    if any(k in user_message.lower() for k in ["stop calling", "opt out", "remove my number", "dnd"]):
        return (
            f"Understood. I have marked your number as opted out in {settings['company_name']}'s DND register immediately.",
            "Compliance Handler",
        )
    if retrieved:
        top_lines = retrieved[0]["content"].replace("\n", " · ")
        return (
            f"Based on our property database ({retrieved[0]['document_name']}): {top_lines[:320]}. "
            "Would you like to share your preferred date and time for a site visit? "
            "(Tip: Add GROQ_API_KEY in Streamlit Secrets for full conversational AI replies.)",
            "RAG Retrieval Only",
        )
    return (
        "I could not find an exact match in our property documents yet. Could you share your preferred city, "
        "budget, and BHK requirement? (Tip: Add GROQ_API_KEY in Streamlit Secrets for full conversational AI.)",
        "RAG Retrieval Only",
    )


def synthesize_elevenlabs(text: str) -> bytes | None:
    api_key = get_secret("ELEVENLABS_API_KEY")
    voice_id = get_secret("ELEVENLABS_VOICE_ID", "21m00Tcm4TlvDq8ikWAM")
    if not api_key:
        return None
    try:
        r = requests.post(
            f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}",
            headers={"xi-api-key": api_key, "Content-Type": "application/json"},
            json={"text": text[:600], "model_id": "eleven_multilingual_v2"},
            timeout=20,
        )
        if r.ok:
            return r.content
    except Exception:
        pass
    return None


# ---------------------------------------------------------------------------
# Auth Gate Page (Create Account -> Sign In)
# ---------------------------------------------------------------------------
def render_auth_page(state: dict[str, Any]) -> None:
    has_accounts = len(state.get("users", [])) > 0
    if "auth_mode" not in st.session_state:
        st.session_state["auth_mode"] = "Sign In" if has_accounts else "Create Account"

    left, right = st.columns([1.25, 1], gap="large")
    with left:
        st.markdown(
            """
            <div class="acma-hero" style="min-height: 490px; display: flex; flex-direction: column; justify-content: space-between;">
              <div>
                <p class="acma-hero-kicker">ACMA Real Estate Company</p>
                <h1 class="acma-hero-title" style="font-size: 2.6rem;">Intelligent voice calling,<br/>grounded in your portfolio.</h1>
                <p class="acma-hero-sub">
                  Automate inbound and outbound buyer calls, retrieve verified property specs via RAG,
                  qualify leads automatically, and schedule confirmed site visits from one platform.
                </p>
              </div>
              <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; border-top: 1px solid rgba(255,255,255,0.16); padding-top: 1.2rem; font-size: 0.8rem;">
                <div><strong style="color:#DFBE82;">Voice Studio</strong><br/><span style="color:#C2CFD1;">Consent-first calling</span></div>
                <div><strong style="color:#DFBE82;">RAG Engine</strong><br/><span style="color:#C2CFD1;">PDF · CSV · TXT grounded</span></div>
                <div><strong style="color:#DFBE82;">Site Visits</strong><br/><span style="color:#C2CFD1;">Live slot verification</span></div>
              </div>
            </div>
            """,
            unsafe_allow_html=True,
        )

    with right:
        st.markdown("<h2 class='acma-display' style='margin-top:0.5rem;'>Welcome to ACMA</h2>", unsafe_allow_html=True)
        mode = st.radio(
            "Authentication mode",
            ["Create Account", "Sign In"],
            index=0 if st.session_state["auth_mode"] == "Create Account" else 1,
            horizontal=True,
            label_visibility="collapsed",
        )
        st.session_state["auth_mode"] = mode

        if st.session_state.get("auth_notice"):
            st.success(st.session_state.pop("auth_notice"))

        if mode == "Create Account":
            if not has_accounts:
                st.info("Create your ACMA Real Estate Company account first, then sign in to enter the dashboard.")
            with st.form("register_form", clear_on_submit=False):
                full_name = st.text_input("Full Name", placeholder="Enter your full name")
                email = st.text_input("Email Address", placeholder="you@example.com")
                password = st.text_input("Password", type="password", placeholder="At least 8 characters")
                confirm = st.text_input("Confirm Password", type="password", placeholder="Re-enter password")
                submitted = st.form_submit_button("Create Account", type="primary", use_container_width=True)
                if submitted:
                    clean_email = email.strip().lower()
                    if len(full_name.strip()) < 2:
                        st.error("Please enter your full name (at least 2 characters).")
                    elif not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", clean_email):
                        st.error("Please enter a valid email address.")
                    elif len(password) < 8:
                        st.error("Password must be at least 8 characters.")
                    elif password != confirm:
                        st.error("Passwords do not match.")
                    elif any(u["email"] == clean_email for u in state["users"]):
                        st.error("An account with this email already exists. Please sign in.")
                    else:
                        pw_hash, salt = hash_password(password)
                        state["users"].append({
                            "id": make_id("usr"),
                            "name": full_name.strip(),
                            "email": clean_email,
                            "role": "admin" if len(state["users"]) == 0 else "member",
                            "password_hash": pw_hash,
                            "password_salt": salt,
                            "created_at": datetime.now().isoformat(timespec="seconds"),
                        })
                        save_store(state)
                        st.session_state["auth_mode"] = "Sign In"
                        st.session_state["prefill_email"] = clean_email
                        st.session_state["auth_notice"] = "Account created successfully. Please sign in to continue."
                        st.rerun()
        else:
            with st.form("login_form"):
                email = st.text_input("Email Address", value=st.session_state.get("prefill_email", ""))
                password = st.text_input("Password", type="password")
                submitted = st.form_submit_button("Sign In", type="primary", use_container_width=True)
                if submitted:
                    clean_email = email.strip().lower()
                    user = next((u for u in state["users"] if u["email"] == clean_email), None)
                    if not user or not verify_password(password, user["password_hash"], user["password_salt"]):
                        st.error("Invalid email or password.")
                    else:
                        st.session_state["current_user"] = {
                            "id": user["id"],
                            "name": user["name"],
                            "email": user["email"],
                            "role": user["role"],
                        }
                        st.rerun()


# ---------------------------------------------------------------------------
# App Views
# ---------------------------------------------------------------------------
def render_overview(state: dict[str, Any]) -> None:
    company = html.escape(state["settings"]["company_name"])
    st.markdown(
        f"""
        <div class="acma-hero">
          <p class="acma-hero-kicker">{company}</p>
          <h1 class="acma-hero-title">Voice concierge operations and property intelligence.</h1>
          <p class="acma-hero-sub">
            Manage inbound and outbound buyer calls, verify live RAG property knowledge,
            qualify leads automatically, and schedule confirmed site visits from one workspace.
          </p>
        </div>
        """,
        unsafe_allow_html=True,
    )

    total_calls = len(state["calls"])
    completed_calls = sum(1 for c in state["calls"] if c["call_status"] == "Completed")
    rate = int(round((completed_calls / total_calls) * 100)) if total_calls else 0
    hot = sum(1 for l in state["leads"] if l["lead_category"] == "Hot Lead")
    warm = sum(1 for l in state["leads"] if l["lead_category"] == "Warm Lead")
    cold = sum(1 for l in state["leads"] if l["lead_category"] == "Cold Lead")
    active_props = sum(1 for p in state["properties"] if p["availability_status"] != "Sold Out")
    scheduled_visits = sum(1 for a in state["appointments"] if a["appointment_status"] in {"Scheduled", "Pending"})

    k1, k2, k3, k4, k5 = st.columns(5)
    for col, label, value, note in [
        (k1, "Total Calls", total_calls, f"{rate}% completion rate"),
        (k2, "Qualified Leads", len(state["leads"]), f"{hot} Hot · {warm} Warm · {cold} Cold"),
        (k3, "Active Listings", active_props, f"of {len(state['properties'])} portfolio units"),
        (k4, "Site Visits", scheduled_visits, "Confirmed & pending"),
        (k5, "RAG Index", len(state["chunks"]), f"{len(state['documents'])} documents"),
    ]:
        with col:
            st.markdown(
                f"""
                <div class="acma-card">
                  <p class="acma-kpi-label">{label}</p>
                  <p class="acma-kpi-value">{value}</p>
                  <p class="acma-kpi-note">{note}</p>
                </div>
                """,
                unsafe_allow_html=True,
            )

    st.write("")
    c1, c2 = st.columns(2, gap="medium")
    with c1:
        st.subheader("Lead Qualification Breakdown")
        lead_df = pd.DataFrame({
            "Category": ["Hot Lead", "Warm Lead", "Cold Lead"],
            "Count": [hot, warm, cold],
        }).set_index("Category")
        st.bar_chart(lead_df, color="#0F766E")
    with c2:
        st.subheader("Call Outcomes")
        call_df = pd.DataFrame({
            "Outcome": ["Inbound", "Outbound", "Escalated", "Opted Out"],
            "Count": [
                sum(1 for c in state["calls"] if c["call_type"] == "Inbound"),
                sum(1 for c in state["calls"] if c["call_type"] == "Outbound"),
                sum(1 for c in state["calls"] if c["call_status"] == "Escalated"),
                sum(1 for c in state["calls"] if c["call_status"] == "Opted Out"),
            ],
        }).set_index("Outcome")
        st.bar_chart(call_df, color="#0D1F23")

    st.subheader("Recent Call Activity")
    if state["calls"]:
        df = pd.DataFrame([
            {
                "Caller": c["customer_name"],
                "Phone": c["phone_number"],
                "Direction": c["call_type"],
                "Status": c["call_status"],
                "Lead": c["lead_category"],
                "Duration (s)": c["call_duration_sec"],
            }
            for c in state["calls"][:8]
        ])
        st.dataframe(df, use_container_width=True, hide_index=True)


def render_voice_agent(state: dict[str, Any]) -> None:
    st.markdown("<h1 class='acma-display'>AI Voice Calling Studio</h1>", unsafe_allow_html=True)
    settings = state["settings"]

    if "call_active" not in st.session_state:
        st.session_state["call_active"] = False
        st.session_state["call_transcript"] = []
        st.session_state["call_chunks"] = []
        st.session_state["call_customer"] = {}
        st.session_state["call_escalated"] = False
        st.session_state["call_opted_out"] = False
        st.session_state["call_engine"] = ""

    left, right = st.columns([1.45, 1], gap="large")

    with left:
        if not st.session_state["call_active"]:
            st.markdown("<div class='acma-card'>", unsafe_allow_html=True)
            direction = st.radio("Call Direction", ["Inbound", "Outbound"], horizontal=True)
            eligible = [c for c in state["customers"] if not c.get("dnd_opted_out")]
            picked_cust = None
            if direction == "Outbound" and eligible:
                label = st.selectbox(
                    "Select Consented Lead",
                    ["Dial new number"] + [f"{c['name']} ({c['phone_number']})" for c in eligible],
                )
                if label != "Dial new number":
                    picked_cust = eligible[[f"{c['name']} ({c['phone_number']})" for c in eligible].index(label)]

            c_name = st.text_input("Customer Name", value=picked_cust["name"] if picked_cust else "")
            c_phone = st.text_input("Phone Number", value=picked_cust["phone_number"] if picked_cust else "+91 98400 12345")
            consent_ok = True
            if direction == "Outbound" and settings.get("require_outbound_consent", True):
                consent_ok = st.checkbox(
                    f"Customer explicitly consented to outbound calls ({settings['calling_window_start']}–{settings['calling_window_end']} IST)."
                )
            if st.button(f"Start {direction} Call", type="primary", use_container_width=True):
                if direction == "Outbound" and not consent_ok:
                    st.error("TRAI Compliance: Confirm outbound call consent before dialing.")
                else:
                    notice = f" {settings['recording_notice_script']}" if settings.get("recording_notice_enabled") else ""
                    greeting = (
                        f"Hello{' ' + c_name if c_name else ''}! This is {settings['agent_name']} from "
                        f"{settings['company_name']}.{notice} How can I help with your property search today?"
                    )
                    st.session_state["call_active"] = True
                    st.session_state["call_type"] = direction
                    st.session_state["call_customer"] = {
                        "name": c_name or "Caller",
                        "phone_number": c_phone,
                    }
                    st.session_state["call_transcript"] = [
                        {"role": "agent", "text": greeting, "timestamp": datetime.now().strftime("%H:%M:%S")}
                    ]
                    st.session_state["call_chunks"] = []
                    st.session_state["call_escalated"] = False
                    st.session_state["call_opted_out"] = False
                    st.session_state.pop("last_audio", None)
                    st.rerun()
            st.markdown("</div>", unsafe_allow_html=True)
        else:
            st.caption(
                f"{st.session_state.get('call_type', 'Inbound')} Call Active · "
                f"{st.session_state['call_customer'].get('name', 'Caller')} · "
                f"Engine: {st.session_state.get('call_engine') or 'Ready'}"
            )
            agent_label = html.escape(settings["agent_name"])
            for msg in st.session_state["call_transcript"]:
                safe_text = html.escape(msg["text"])
                safe_ts = html.escape(msg["timestamp"])
                if msg["role"] in {"handoff", "system"}:
                    st.markdown(f"<div class='acma-notice'>{safe_text}</div>", unsafe_allow_html=True)
                elif msg["role"] == "customer":
                    st.markdown(
                        f"<div class='acma-msg-customer'>{safe_text}"
                        f"<div class='acma-msg-meta'>Customer · {safe_ts}</div></div>",
                        unsafe_allow_html=True,
                    )
                else:
                    st.markdown(
                        f"<div class='acma-msg-agent'>{safe_text}"
                        f"<div class='acma-msg-meta'>{agent_label} · {safe_ts}</div></div>",
                        unsafe_allow_html=True,
                    )

            with st.form("voice_turn_form", clear_on_submit=True):
                user_text = st.text_input(
                    "Customer Message",
                    placeholder="e.g., I am looking for a 2BHK apartment in Chennai around 60 lakhs.",
                )
                b1, b2, b3 = st.columns([2, 1, 1])
                send_clicked = b1.form_submit_button("Send Message", type="primary", use_container_width=True)
                handoff_clicked = b2.form_submit_button("Human Handoff", use_container_width=True)
                end_clicked = b3.form_submit_button("End & Save", use_container_width=True)

            if send_clicked and user_text.strip():
                ts = datetime.now().strftime("%H:%M:%S")
                st.session_state["call_transcript"].append({"role": "customer", "text": user_text.strip(), "timestamp": ts})
                chunks = retrieve_chunks(user_text, state, top_k=4)
                st.session_state["call_chunks"] = chunks
                try:
                    reply, engine = call_groq_agent(
                        user_text.strip(),
                        chunks,
                        st.session_state["call_transcript"],
                        settings,
                    )
                except Exception as exc:
                    reply, engine = f"Could not reach LLM API: {exc}", "Error"
                st.session_state["call_engine"] = engine
                st.session_state["call_transcript"].append({"role": "agent", "text": reply, "timestamp": datetime.now().strftime("%H:%M:%S")})
                if any(k in user_text.lower() for k in ["human", "advisor", "nri", "legal", "complaint"]):
                    st.session_state["call_escalated"] = True
                    st.session_state["call_transcript"].append({
                        "role": "handoff",
                        "text": f"Escalated to human sales advisor ({settings['escalation_phone']}).",
                        "timestamp": datetime.now().strftime("%H:%M:%S"),
                    })
                if any(k in user_text.lower() for k in ["stop calling", "opt out", "dnd"]):
                    st.session_state["call_opted_out"] = True
                    st.session_state["call_transcript"].append({
                        "role": "system",
                        "text": "DND Opt-Out recorded. Outbound calling suppressed.",
                        "timestamp": datetime.now().strftime("%H:%M:%S"),
                    })
                audio_bytes = synthesize_elevenlabs(reply)
                if audio_bytes:
                    st.session_state["last_audio"] = audio_bytes
                st.rerun()

            if handoff_clicked:
                st.session_state["call_escalated"] = True
                st.session_state["call_transcript"].append({
                    "role": "handoff",
                    "text": f"Manual escalation initiated to {settings['escalation_phone']}.",
                    "timestamp": datetime.now().strftime("%H:%M:%S"),
                })
                st.rerun()

            if end_clicked:
                cust = st.session_state["call_customer"]
                status = (
                    "Opted Out"
                    if st.session_state["call_opted_out"]
                    else "Escalated"
                    if st.session_state["call_escalated"]
                    else "Completed"
                )
                state["calls"].insert(0, {
                    "id": make_id("call"),
                    "customer_id": make_id("cust"),
                    "customer_name": cust.get("name", "Caller"),
                    "phone_number": cust.get("phone_number", "+91 90000 00000"),
                    "call_type": st.session_state.get("call_type", "Inbound"),
                    "call_status": status,
                    "call_duration_sec": max(30, len(st.session_state["call_transcript"]) * 22),
                    "recording_notice_given": bool(settings.get("recording_notice_enabled")),
                    "consent_verified": True,
                    "lead_category": "Cold Lead" if status == "Opted Out" else "Warm Lead",
                    "summary": f"{status} {st.session_state.get('call_type', 'Inbound')} call with {len(st.session_state['call_transcript'])} turns.",
                    "created_at": datetime.now().isoformat(timespec="seconds"),
                    "transcript": st.session_state["call_transcript"],
                })
                save_store(state)
                st.session_state["call_active"] = False
                st.session_state.pop("last_audio", None)
                st.success("Call transcript saved to Call History.")
                st.rerun()

            if st.session_state.get("last_audio"):
                st.audio(st.session_state["last_audio"], format="audio/mpeg")

    with right:
        st.subheader("Retrieved RAG Sources")
        chunks = st.session_state.get("call_chunks", [])
        if not chunks:
            st.caption("Matching property chunks appear here automatically when the caller asks a question.")
        else:
            for ch in chunks:
                st.markdown(f"**{ch['document_name']}** · `{int(ch['score'] * 100)}% match`")
                st.progress(max(0.05, min(1.0, ch["score"])))
                st.caption(ch["content"][:300])


def render_properties(state: dict[str, Any]) -> None:
    st.markdown("<h1 class='acma-display'>Property Portfolio</h1>", unsafe_allow_html=True)
    search = st.text_input("Search property, locality, city, or amenity")
    cities = ["All"] + sorted({p["city"] for p in state["properties"]})
    city = st.selectbox("City Filter", cities)

    filtered = [
        p for p in state["properties"]
        if (city == "All" or p["city"] == city)
        and (
            not search.strip()
            or search.lower() in p["property_name"].lower()
            or search.lower() in p["location"].lower()
            or search.lower() in " ".join(p["amenities"]).lower()
        )
    ]

    for p in filtered:
        with st.container(border=True):
            c1, c2 = st.columns([3, 1])
            c1.markdown(f"**{p['property_name']}** · {p['location']}, {p['city']}")
            c1.caption(
                f"{str(p['bedrooms']) + 'BHK ' if p['bedrooms'] > 0 else ''}{p['property_type']} · "
                f"{p['area_sqft']:,} sq ft · {p['possession']} · RERA: `{p['rera_id']}`"
            )
            c1.write(p["description"])
            c2.markdown(f"### {p['price_display']}")
            new_status = c2.selectbox(
                "Status",
                ["Available", "Limited", "Sold Out"],
                index=["Available", "Limited", "Sold Out"].index(p["availability_status"]),
                key=f"status_{p['id']}",
            )
            if new_status != p["availability_status"]:
                p["availability_status"] = new_status
                sync_property_chunks(state)
                st.rerun()

    with st.expander("Add New Property"):
        with st.form("add_prop_form"):
            a1, a2 = st.columns(2)
            p_name = a1.text_input("Property Name")
            p_loc = a2.text_input("Locality")
            p_city = a1.text_input("City", value="Chennai")
            p_price = a2.number_input("Price (INR Lakhs)", min_value=1.0, value=65.0, step=1.0)
            p_type = a1.selectbox("Type", ["Apartment", "Villa", "Penthouse", "Plot"])
            p_area = a2.number_input("Area (sq ft)", min_value=100, value=1200)
            p_beds = a1.number_input("Bedrooms", min_value=0, max_value=10, value=2)
            p_baths = a2.number_input("Bathrooms", min_value=0, max_value=10, value=2)
            p_amenities = st.text_input("Amenities (comma-separated)", value="Covered parking, Gym, Security")
            p_desc = st.text_area("Description")
            if st.form_submit_button("Save & Sync to RAG", type="primary"):
                if p_name.strip() and p_loc.strip():
                    state["properties"].insert(0, {
                        "id": make_id("prop"),
                        "property_name": p_name.strip(),
                        "location": p_loc.strip(),
                        "city": p_city.strip() or "Chennai",
                        "price_lakhs": p_price,
                        "price_display": format_indian_price(p_price),
                        "property_type": p_type,
                        "bedrooms": int(p_beds),
                        "bathrooms": int(p_baths),
                        "area_sqft": int(p_area),
                        "amenities": [x.strip() for x in p_amenities.split(",") if x.strip()],
                        "description": p_desc.strip() or f"{p_type} in {p_loc.strip()}, {p_city.strip()}.",
                        "availability_status": "Available",
                        "possession": "Ready to Move",
                        "rera_id": f"RERA/2026/{secrets.randbelow(8999) + 1000}",
                        "created_at": datetime.now().isoformat(timespec="seconds"),
                    })
                    sync_property_chunks(state)
                    st.success("Property added and indexed into RAG.")
                    st.rerun()


def render_knowledge_base(state: dict[str, Any]) -> None:
    st.markdown("<h1 class='acma-display'>RAG Knowledge Base</h1>", unsafe_allow_html=True)
    uploaded = st.file_uploader("Upload property brochures or catalogs (PDF, CSV, TXT)", type=["pdf", "csv", "txt"])
    if uploaded and st.button("Extract & Index Document", type="primary"):
        ext = uploaded.name.split(".")[-1].lower()
        raw_bytes = uploaded.read()
        text = ""
        if ext == "pdf":
            if PdfReader is None:
                st.error("Install pypdf to parse PDF uploads.")
            else:
                try:
                    reader = PdfReader(io.BytesIO(raw_bytes))
                    text = "\n\n".join(page.extract_text() or "" for page in reader.pages)
                except Exception as exc:
                    st.error(f"Could not extract text from PDF: {exc}")
        else:
            text = raw_bytes.decode("utf-8", errors="ignore")

        if text.strip():
            raw_chunks = parse_csv_chunks(text) if ext == "csv" else split_text_chunks(text)
            doc_id = make_id("doc")
            state["documents"].insert(0, {
                "id": doc_id,
                "filename": uploaded.name,
                "file_type": ext,
                "chunk_count": len(raw_chunks),
                "size_bytes": len(raw_bytes),
                "uploaded_at": datetime.now().strftime("%Y-%m-%d"),
                "preview": raw_chunks[0][:160],
            })
            for i, ch in enumerate(raw_chunks):
                state["chunks"].append({
                    "id": f"{doc_id}_c{i}",
                    "document_id": doc_id,
                    "document_name": uploaded.name,
                    "property_id": None,
                    "content": ch,
                    "keywords": extract_keywords(ch),
                })
            save_store(state)
            st.success(f"Indexed {uploaded.name} into {len(raw_chunks)} searchable chunks.")
            st.rerun()

    st.subheader("Test Knowledge Retrieval")
    q = st.text_input("Ask a question to verify RAG matching", placeholder="2BHK apartment in Chennai around 60 lakhs")
    if q.strip():
        matches = retrieve_chunks(q, state, top_k=4)
        for ch in matches:
            with st.container(border=True):
                st.markdown(f"**{ch['document_name']}** — `{int(ch['score'] * 100)}% relevance`")
                st.text(ch["content"])

    st.subheader("Indexed Documents")
    st.dataframe(pd.DataFrame(state["documents"]), use_container_width=True, hide_index=True)


def render_leads(state: dict[str, Any]) -> None:
    st.markdown("<h1 class='acma-display'>Leads & Customers</h1>", unsafe_allow_html=True)
    cmap = {c["id"]: c for c in state["customers"]}
    cat_filter = st.radio("Category", ["All", "Hot Lead", "Warm Lead", "Cold Lead"], horizontal=True)

    rows = []
    for l in state["leads"]:
        cust = cmap.get(l["customer_id"])
        if not cust:
            continue
        if cat_filter != "All" and l["lead_category"] != cat_filter:
            continue
        rows.append({
            "Name": cust["name"],
            "Phone": cust["phone_number"],
            "Location": cust["preferred_location"],
            "Budget": cust["budget_display"],
            "Type": cust["property_type"],
            "Category": l["lead_category"],
            "Status": l["follow_up_status"],
            "DND Opt-Out": "Yes" if cust.get("dnd_opted_out") else "No",
            "Summary": l["summary"],
        })

    df = pd.DataFrame(rows)
    st.dataframe(df, use_container_width=True, hide_index=True)
    if not df.empty:
        st.download_button(
            "Export Leads CSV",
            df.to_csv(index=False).encode("utf-8"),
            file_name="acma_real_estate_leads.csv",
            mime="text/csv",
        )


def render_calls(state: dict[str, Any]) -> None:
    st.markdown("<h1 class='acma-display'>Call History & Transcripts</h1>", unsafe_allow_html=True)
    if not state["calls"]:
        st.info("No calls recorded yet.")
        return
    options = [f"{c['customer_name']} — {c['call_type']} ({c['call_status']})" for c in state["calls"]]
    idx = st.selectbox("Select Call", range(len(options)), format_func=lambda i: options[i])
    call = state["calls"][idx]
    st.caption(f"Phone: {call['phone_number']} · Lead: {call['lead_category']} · Duration: {call['call_duration_sec']}s")
    st.write(call["summary"])
    for m in call["transcript"]:
        safe_text = html.escape(m["text"])
        safe_ts = html.escape(m["timestamp"])
        if m["role"] in {"handoff", "system"}:
            st.markdown(f"<div class='acma-notice'>{safe_text}</div>", unsafe_allow_html=True)
        elif m["role"] == "customer":
            st.markdown(f"<div class='acma-msg-customer'>{safe_text}<div class='acma-msg-meta'>Customer · {safe_ts}</div></div>", unsafe_allow_html=True)
        else:
            st.markdown(f"<div class='acma-msg-agent'>{safe_text}<div class='acma-msg-meta'>AI Agent · {safe_ts}</div></div>", unsafe_allow_html=True)


def render_appointments(state: dict[str, Any]) -> None:
    st.markdown("<h1 class='acma-display'>Site Visit Appointments</h1>", unsafe_allow_html=True)
    st.dataframe(pd.DataFrame(state["appointments"]), use_container_width=True, hide_index=True)

    st.subheader("Schedule Verified Site Visit")
    bookable = [p for p in state["properties"] if p["availability_status"] != "Sold Out"]
    if not bookable:
        st.warning("No available properties to schedule.")
        return
    prop_labels = [f"{p['property_name']} — {p['location']} ({p['price_display']})" for p in bookable]
    p_idx = st.selectbox("Property", range(len(bookable)), format_func=lambda i: prop_labels[i])
    prop = bookable[p_idx]
    visit_date = st.date_input("Preferred Date", value=(datetime.now() + timedelta(days=1)).date()).strftime("%Y-%m-%d")
    open_slots = [s for s in ALLOWED_SLOTS if not is_slot_booked(state, prop["id"], visit_date, s)]
    if not open_slots:
        st.warning("All slots on this date are booked. Choose another day.")
    else:
        with st.form("book_apt_form"):
            slot = st.selectbox("Available Hourly Slots (IST)", open_slots)
            cname = st.text_input("Customer Name")
            cphone = st.text_input("Phone Number", value="+91 ")
            notes = st.text_input("Notes")
            if st.form_submit_button("Confirm Booking", type="primary"):
                if not cname.strip() or not cphone.strip():
                    st.error("Customer name and phone number are required.")
                elif is_slot_booked(state, prop["id"], visit_date, slot):
                    st.error("That slot was just booked. Please select another time.")
                else:
                    state["appointments"].insert(0, {
                        "id": make_id("apt"),
                        "customer_id": make_id("cust"),
                        "customer_name": cname.strip(),
                        "phone_number": cphone.strip(),
                        "property_id": prop["id"],
                        "property_name": prop["property_name"],
                        "location": f"{prop['location']}, {prop['city']}",
                        "appointment_date": visit_date,
                        "appointment_time": slot,
                        "appointment_status": "Scheduled",
                        "notes": notes.strip() or "Scheduled via ACMA Streamlit desk.",
                    })
                    save_store(state)
                    st.success(f"Confirmed site visit for {prop['property_name']} on {visit_date} at {slot}.")
                    st.rerun()


def render_settings(state: dict[str, Any]) -> None:
    st.markdown("<h1 class='acma-display'>Agent & Compliance Settings</h1>", unsafe_allow_html=True)
    s = state["settings"]
    with st.form("settings_form"):
        company_name = st.text_input("Company Name", value=s["company_name"])
        agent_name = st.text_input("AI Agent Name", value=s["agent_name"])
        escalation_phone = st.text_input("Human Escalation Phone", value=s["escalation_phone"])
        c1, c2 = st.columns(2)
        win_start = c1.text_input("Calling Window Start (IST)", value=s["calling_window_start"])
        win_end = c2.text_input("Calling Window End (IST)", value=s["calling_window_end"])
        req_consent = st.checkbox("Require outbound call consent confirmation", value=s["require_outbound_consent"])
        rec_notice = st.checkbox("Announce call recording disclosure", value=s["recording_notice_enabled"])
        rec_script = st.text_area("Recording Notice Script", value=s["recording_notice_script"])
        if st.form_submit_button("Save Settings", type="primary"):
            s.update({
                "company_name": company_name.strip() or "ACMA Real Estate Company",
                "agent_name": agent_name.strip() or "Maya",
                "escalation_phone": escalation_phone.strip(),
                "calling_window_start": win_start.strip(),
                "calling_window_end": win_end.strip(),
                "require_outbound_consent": req_consent,
                "recording_notice_enabled": rec_notice,
                "recording_notice_script": rec_script.strip(),
            })
            save_store(state)
            st.success("Settings saved.")

    if st.button("Restore Sample Dataset"):
        users = state.get("users", [])
        fresh = create_seed_state()
        fresh["users"] = users
        save_store(fresh)
        st.success("Sample dataset restored.")
        st.rerun()


# ---------------------------------------------------------------------------
# Main Entrypoint
# ---------------------------------------------------------------------------
def main() -> None:
    state = load_store()
    user = st.session_state.get("current_user")
    if not user:
        render_auth_page(state)
        return

    with st.sidebar:
        st.markdown(
            """
            <div style="padding: 0.4rem 0 1rem 0; border-bottom: 1px solid rgba(255,255,255,0.1); margin-bottom: 1rem;">
              <div style="font-family: 'Fraunces', Georgia, serif; font-size: 1.55rem; color: #FAF8F4;">ACMA</div>
              <div style="font-size: 0.72rem; color: #B8C6C9; letter-spacing: 0.04em;">Real Estate Company</div>
            </div>
            """,
            unsafe_allow_html=True,
        )
        page = st.radio(
            "Navigation",
            [
                "Overview",
                "Voice Agent",
                "Properties",
                "Knowledge Base",
                "Leads",
                "Calls",
                "Appointments",
                "Settings",
            ],
            label_visibility="collapsed",
        )
        st.markdown("---")
        st.markdown(f"**{user['name']}**")
        st.caption(user["email"])
        if st.button("Sign Out", use_container_width=True):
            st.session_state.pop("current_user", None)
            st.session_state["auth_mode"] = "Sign In"
            st.rerun()

    if page == "Overview":
        render_overview(state)
    elif page == "Voice Agent":
        render_voice_agent(state)
    elif page == "Properties":
        render_properties(state)
    elif page == "Knowledge Base":
        render_knowledge_base(state)
    elif page == "Leads":
        render_leads(state)
    elif page == "Calls":
        render_calls(state)
    elif page == "Appointments":
        render_appointments(state)
    elif page == "Settings":
        render_settings(state)


if __name__ == "__main__":
    main()
