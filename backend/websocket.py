import asyncio
from collections import defaultdict
from typing import Dict, Set


class Subscription:
    def __init__(self, match_id: str):
        self.match_id = match_id
        self.queue: asyncio.Queue = asyncio.Queue(maxsize=500)


class ConnectionManager:
    def __init__(self):
        self._subscribers: Dict[str, Set[Subscription]] = defaultdict(set)

    def subscribe(self, match_id: str) -> Subscription:
        sub = Subscription(match_id)
        self._subscribers[match_id].add(sub)
        return sub

    def unsubscribe(self, sub: Subscription) -> None:
        subs = self._subscribers.get(sub.match_id)
        if subs and sub in subs:
            subs.discard(sub)
            if not subs:
                self._subscribers.pop(sub.match_id, None)

    async def broadcast(self, match_id: str, message: dict) -> None:
        subs = list(self._subscribers.get(match_id, set()))
        for sub in subs:
            if sub.queue.full():
                try:
                    sub.queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                sub.queue.put_nowait(message)
            except asyncio.QueueFull:
                pass

    def active_count(self, match_id: str) -> int:
        return len(self._subscribers.get(match_id, set()))


manager = ConnectionManager()
