from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship

from database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    name = Column(String(120), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default="fan", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    predictions = relationship("Prediction", back_populates="user")
    chat_messages = relationship("ChatMessage", back_populates="user")


class Match(Base):
    __tablename__ = "matches"

    id = Column(String(64), primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    team1 = Column(String(80), nullable=False)
    team2 = Column(String(80), nullable=False)
    team1_short = Column(String(10), nullable=False)
    team2_short = Column(String(10), nullable=False)
    status = Column(String(30), default="live", nullable=False)
    current_innings = Column(Integer, default=1, nullable=False)
    runs = Column(Integer, default=0, nullable=False)
    wickets = Column(Integer, default=0, nullable=False)
    legal_balls = Column(Integer, default=0, nullable=False)
    target = Column(Integer, nullable=True)
    last_seq = Column(Integer, default=0, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Ball(Base):
    __tablename__ = "balls"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(String(64), ForeignKey("matches.id", ondelete="CASCADE"), index=True, nullable=False)
    seq = Column(Integer, nullable=False, index=True)
    innings = Column(Integer, nullable=False)
    over = Column(Integer, nullable=False)
    ball_in_over = Column(Integer, nullable=False)
    batsman = Column(String(100), nullable=False)
    bowler = Column(String(100), nullable=False)
    runs_off_bat = Column(Integer, default=0, nullable=False)
    extras = Column(Integer, default=0, nullable=False)
    extra_type = Column(String(20), nullable=True)
    total_runs = Column(Integer, default=0, nullable=False)
    is_legal = Column(Boolean, default=True, nullable=False)
    is_wicket = Column(Boolean, default=False, nullable=False)
    wicket_type = Column(String(40), nullable=True)
    commentary = Column(Text, nullable=True)
    score_runs = Column(Integer, nullable=False)
    score_wickets = Column(Integer, nullable=False)
    score_overs = Column(String(16), nullable=False)
    run_rate = Column(Float, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (UniqueConstraint("match_id", "seq", name="uq_match_seq"),)


class Prediction(Base):
    __tablename__ = "predictions"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(String(64), ForeignKey("matches.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    innings = Column(Integer, nullable=False)
    over = Column(Integer, nullable=False)
    bucket = Column(String(10), nullable=False)
    points_awarded = Column(Integer, nullable=True)
    actual_runs = Column(Integer, nullable=True)
    is_scored = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="predictions")

    __table_args__ = (UniqueConstraint("match_id", "user_id", "innings", "over", name="uq_prediction_user_over"),)


class MatchPrediction(Base):
    __tablename__ = "match_predictions"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(String(128), index=True, nullable=False)
    match_name = Column(String(240), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    predicted_winner = Column(String(120), nullable=False)
    actual_winner = Column(String(120), nullable=True)
    points_awarded = Column(Integer, nullable=True)
    is_scored = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (UniqueConstraint("match_id", "user_id", name="uq_match_winner_user"),)


class CachedScorecard(Base):
    __tablename__ = "cached_scorecards"

    match_id = Column(String(128), primary_key=True, index=True)
    payload_json = Column(Text, nullable=False)
    updated_at_ist = Column(String(80), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(String(64), ForeignKey("matches.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    user_name = Column(String(120), nullable=False)
    text = Column(String(500), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="chat_messages")
