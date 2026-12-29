"""The HTTP API of the styles learnt from the owner's own songs. Learning runs as a job, which the web polls."""
from __future__ import annotations

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field

from . import styles
from .inputs import GivenName
from .routes import refusals, where

router = APIRouter(prefix="/api/music/styles")


class StyleList(BaseModel):
    """The styles, and what the owner confirms for each recording that teaches a new one."""

    styles: list[styles.MusicStyle]
    wording: str = styles.TEACHING_WORDING
    fewest_songs: int = styles.FEWEST_SONGS
    most_songs: int = styles.MOST_SONGS


class StyleName(BaseModel):
    name: GivenName = Field(max_length=80)


@router.get("", response_model=StyleList)
def list_styles() -> StyleList:
    return StyleList(styles=styles.list_styles(*where()))


@router.post("", response_model=styles.MusicStyle, status_code=202)
def learn_style(body: styles.StyleInput) -> styles.MusicStyle:
    """Learn a style from confirmed recordings. The same ``form_key`` sent again is the same style."""
    with refusals():
        return styles.learn(*where(), body)


@router.get("/{style_id}", response_model=styles.MusicStyle)
def read_style(style_id: str) -> styles.MusicStyle:
    with refusals():
        return styles.get_style(*where(), style_id)


@router.patch("/{style_id}", response_model=styles.MusicStyle)
def rename_style(style_id: str, body: StyleName) -> styles.MusicStyle:
    with refusals():
        return styles.rename(*where(), style_id, body.name)


@router.post("/{style_id}/now", response_model=styles.MusicStyle)
def learn_now(style_id: str) -> styles.MusicStyle:
    """Learn without waiting for the quiet minutes."""
    with refusals():
        return styles.learn_now(*where(), style_id)


@router.delete("/{style_id}", status_code=204)
def delete_style(style_id: str) -> Response:
    """Delete a style, or stop learning it. Songs made with it stay."""
    with refusals():
        styles.delete(*where(), style_id)
    return Response(status_code=204)


__all__ = ["router"]
