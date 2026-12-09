from fastapi import FastAPI
from pydantic import BaseModel, Field

from app.model import MarketplaceML

app = FastAPI(title="Shehar Bazaar ML Service", version="1.0.0")
ml = MarketplaceML()


class PredictPriceRequest(BaseModel):
    title: str = ""
    description: str = ""
    subcategory_slug: str = "unknown"
    city_slug: str = "indore"


class ScoreRiskRequest(BaseModel):
    title: str
    description: str = ""
    price: float = Field(ge=0)
    subcategory_slug: str = "unknown"
    city_slug: str = "indore"


class SearchRequest(BaseModel):
    query: str
    candidates: list[str] = Field(default_factory=list)


@app.get("/health")
def health() -> dict:
    return {
        "ok": True,
        "listings_indexed": len(ml.listings),
        "models": ["tfidf_search", "ridge_price_predictor", "logreg_scam_classifier"],
    }


@app.post("/predict-price")
def predict_price(req: PredictPriceRequest) -> dict:
    return ml.predict_price(
        req.title, req.description, req.subcategory_slug, req.city_slug
    )


@app.post("/score-risk")
def score_risk(req: ScoreRiskRequest) -> dict:
    return ml.score_risk(
        req.title, req.description, req.price, req.subcategory_slug, req.city_slug
    )


@app.post("/search")
def search(req: SearchRequest) -> dict:
    return {"scores": ml.search_scores(req.query, req.candidates)}
