import json
import math
import os
import re
from pathlib import Path
from typing import Any

import numpy as np
from scipy.sparse import hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

SYNONYMS = {
    "bullet": "royal enfield classic meteor",
    "scooty": "honda activa tvs jupiter suzuki access dio",
    "phone": "mobile smartphone iphone samsung android",
    "laptop": "notebook macbook dell hp lenovo computer",
    "ac": "air conditioner split window cooling",
    "fridge": "refrigerator cooling",
}

SCAM_EXAMPLES = [
    "army officer transfer urgent sale pay 2000 booking amount on gpay first",
    "military posted selling bullet urgent send token money via qr code",
    "customs seized iphone 15 pro only 9000 paytm first courier charge",
    "leaving country tonight pay advance 1500 booking amount whatsapp only",
    "airport auction macbook pro 12000 send delivery charge advance upi",
    "pay token money first qr scan to receive refund urgent money needed",
    "cisf transfer selling car cheap send transport fee advance phonepe",
    "brand new sealed laptop 8000 pay courier fee before shipping telegram",
    "urgent cash need pay 1000 booking lock price gpay qr code scan",
    "government auction bike 15000 advance payment required before visit",
]


def expand_synonyms(text: str) -> str:
    lower = text.lower()
    extras = [val for key, val in SYNONYMS.items() if re.search(rf"\b{key}\b", lower)]
    return f"{text} {' '.join(extras)}".strip()


def extract_numeric_signals(text: str) -> tuple[float, float]:
    year_match = re.search(r"\b(201\d|202[0-6])\b", text)
    year = float(year_match.group(1)) if year_match else 2021.0
    year = max(2012.0, min(year, 2026.0))

    km_match = re.search(r"([\d,]+)\s*(?:km|kms)\b", text, re.IGNORECASE)
    if km_match:
        km = float(km_match.group(1).replace(",", ""))
    else:
        k_km = re.search(r"(\d+)\s*k\s*(?:km|kms)\b", text, re.IGNORECASE)
        km = float(k_km.group(1)) * 1000.0 if k_km else 15000.0
    return year, min(km, 300000.0)


def load_training_listings() -> list[dict[str, Any]]:
    candidates = [
        Path(__file__).resolve().parents[2] / "data" / "listings_ready.json",
        Path(__file__).resolve().parents[1] / "data" / "listings_ready.json",
    ]
    env_path = os.getenv("TRAINING_DATA_PATH")
    if env_path:
        candidates.insert(0, Path(env_path))

    for p in candidates:
        if p.exists():
            with p.open("r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list) and len(data) >= 10:
                    return data

    return [
        {"title": "Royal Enfield Classic 350 2021", "description": "Single owner 18000 km good condition", "subcategorySlug": "bikes", "citySlug": "indore", "price": 148000},
        {"title": "Honda Activa 6G 2022", "description": "Clean scooter 11000 km", "subcategorySlug": "bikes", "citySlug": "indore", "price": 54000},
        {"title": "iPhone 13 128GB", "description": "Battery health 88% clean box", "subcategorySlug": "mobiles", "citySlug": "bhopal", "price": 34000},
        {"title": "Dell Inspiron i5 Laptop", "description": "8GB RAM 512GB SSD good battery", "subcategorySlug": "laptops", "citySlug": "mumbai", "price": 28000},
        {"title": "AC Service & Gas Refill", "description": "Same day doorstep AC servicing", "subcategorySlug": "repairs", "citySlug": "indore", "price": 499},
    ]


class MarketplaceML:
    def __init__(self) -> None:
        self.listings = load_training_listings()
        self.search_vectorizer: TfidfVectorizer | None = None
        self.price_tfidf: TfidfVectorizer | None = None
        self.price_ohe: OneHotEncoder | None = None
        self.price_scaler: StandardScaler | None = None
        self.price_reg: Ridge | None = None
        self.scam_model: Pipeline | None = None
        self._fit_all()

    def _fit_all(self) -> None:
        # 1. TF-IDF semantic search index
        corpus = [
            expand_synonyms(
                f"{item.get('title', '')} {item.get('description', '')} "
                f"{item.get('subcategorySlug', '')} {item.get('citySlug', '')}"
            )
            for item in self.listings
        ]
        self.search_vectorizer = TfidfVectorizer(
            ngram_range=(1, 2), sublinear_tf=True, max_features=5000
        )
        self.search_vectorizer.fit(corpus)

        # 2. Ridge Regression price predictor on log1p(price)
        texts: list[str] = []
        cats: list[list[str]] = []
        nums: list[list[float]] = []
        y_log: list[float] = []

        for item in self.listings:
            price = float(item.get("price") or 0)
            if price <= 0:
                continue
            text = f"{item.get('title', '')} {item.get('description', '')}".strip()
            year, km = extract_numeric_signals(text)
            texts.append(text)
            cats.append([item.get("subcategorySlug") or "unknown", item.get("citySlug") or "indore"])
            nums.append([year, km])
            y_log.append(math.log1p(price))

        if texts:
            self.price_tfidf = TfidfVectorizer(ngram_range=(1, 2), max_features=1500)
            self.price_ohe = OneHotEncoder(handle_unknown="ignore")
            self.price_scaler = StandardScaler()
            self.price_reg = Ridge(alpha=3.0)

            X_txt = self.price_tfidf.fit_transform(texts)
            X_cat = self.price_ohe.fit_transform(cats)
            X_num = self.price_scaler.fit_transform(np.array(nums, dtype=float))
            X = hstack([X_txt, X_cat, X_num])
            self.price_reg.fit(X, np.array(y_log, dtype=float))

        # 3. TF-IDF + Logistic Regression scam detector
        normal_texts = [
            f"{item.get('title', '')} {item.get('description', '')}"
            for item in self.listings
        ]
        train_texts = normal_texts + SCAM_EXAMPLES
        train_labels = [0] * len(normal_texts) + [1] * len(SCAM_EXAMPLES)
        self.scam_model = Pipeline(
            [
                ("tfidf", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True)),
                ("clf", LogisticRegression(class_weight="balanced", max_iter=500)),
            ]
        )
        self.scam_model.fit(train_texts, train_labels)

    def predict_price(
        self, title: str, description: str, subcategory_slug: str, city_slug: str = "indore"
    ) -> dict[str, int]:
        if not self.price_reg:
            return {"predicted_price": 0, "low_estimate": 0, "high_estimate": 0}
        text = f"{title} {description}".strip()
        year, km = extract_numeric_signals(text)
        X = hstack(
            [
                self.price_tfidf.transform([text]),
                self.price_ohe.transform([[subcategory_slug or "unknown", city_slug or "indore"]]),
                self.price_scaler.transform(np.array([[year, km]], dtype=float)),
            ]
        )
        pred_log = float(self.price_reg.predict(X)[0])
        predicted = max(300, int(round(math.expm1(pred_log))))
        return {
            "predicted_price": predicted,
            "low_estimate": max(200, int(round(predicted * 0.8))),
            "high_estimate": int(round(predicted * 1.2)),
        }

    def score_risk(
        self, title: str, description: str, price: float, subcategory_slug: str, city_slug: str = "indore"
    ) -> dict[str, Any]:
        text = f"{title} {description}".strip()
        prob = float(self.scam_model.predict_proba([text])[0][1]) if self.scam_model else 0.0
        price_pred = self.predict_price(title, description, subcategory_slug, city_slug)
        expected = price_pred["predicted_price"]
        price_ratio = round(price / expected, 3) if expected > 0 else 1.0

        anomaly_boost = 0.28 if (expected > 0 and price_ratio < 0.35) else 0.0
        combined = min(1.0, prob + anomaly_boost)
        level = "high" if combined >= 0.72 else "medium" if combined >= 0.45 else "low"

        return {
            "scam_probability": round(combined, 3),
            "text_scam_probability": round(prob, 3),
            "risk_level": level,
            "predicted_price": expected,
            "price_ratio": price_ratio,
        }

    def search_scores(self, query: str, candidate_texts: list[str]) -> list[float]:
        if not self.search_vectorizer or not candidate_texts:
            return [0.0] * len(candidate_texts)
        q_vec = self.search_vectorizer.transform([expand_synonyms(query)])
        c_vecs = self.search_vectorizer.transform([expand_synonyms(t) for t in candidate_texts])
        sims = cosine_similarity(q_vec, c_vecs)[0]
        return [round(float(s), 4) for s in sims]
