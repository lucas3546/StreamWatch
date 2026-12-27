import { useEffect, useState } from "react";
import {
  getPagedRooms,
  type GetPagedRoomsItem,
  type GetPagedRoomsRequest,
} from "../../services/roomService";
import RoomCard from "../../components/cards/RoomCard";
import RoomGrid from "../../components/grids/RoomGrid";
import { Link, useParams } from "react-router";
import { useSignalR } from "../../hooks/useSignalR";
import { TbReload } from "react-icons/tb";
import Icon from "../../components/icon/Icon";

interface RoomPageProps {
  category?: string;
  order?: GetPagedRoomsRequest["orderBy"];
}

export default function RoomsPage({ category, order = "Recent" }: RoomPageProps) {
  const { categoryName } = useParams();
  const selectedCategory = categoryName || category || "All";
  return <RoomList key={selectedCategory} category={selectedCategory} order={order} />;
}

function RoomList({ category, order }: Required<RoomPageProps>) {
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [rooms, setRooms] = useState<GetPagedRoomsItem[]>([]);
  const [pendingRooms, setPendingRooms] = useState<GetPagedRoomsItem[]>([]);
  const [loading, setLoading] = useState(false);
  const { connection } = useSignalR();

  useEffect(() => {
    const fetchRooms = async () => {
      if (loading) return;
      setLoading(true);
      console.log("fetching rooms");
      try {
        const data = await getPagedRooms({
          pageNumber: page,
          pageSize: 10,
          category,
          includeNswf: true,
          orderBy: order,
        });
        console.log(data);
        setRooms((prev) => [...prev, ...data.items]);
        setTotalPages(data.totalPages);
      } catch (err) {
        console.error("Error fetching rooms:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchRooms();
  }, [order, page]);

  useEffect(() => {
    if (!connection || !category) return;

    connection
      .invoke("JoinRoomCreatedCategoryGroup", category)
      .catch((err) => console.error("Error joining group:", err));

    const handler = (data: any) => {
      const newRoom: GetPagedRoomsItem = {
        roomId: data.roomId,
        thumbnailUrl: data.thumbnailUrl,
        title: data.title,
        category: data.category,
        provider: data.provider,
        userCount: data.userCount,
        createdAt: data.createdAt,
        isPublic: data.isPublic,
      };

      setPendingRooms((prev) => [newRoom, ...prev]);
    };

    connection.off(`ReceiveCreatedRoom`, handler);

    if (order !== "MostUsers") {
      connection.on(`ReceiveCreatedRoom`, handler);
    }

    return () => {
      connection.off(`ReceiveCreatedRoom`, handler);
      connection
        .invoke("LeaveRoomCreatedCategoryGroup", category)
        .catch((err) => console.error("Error leaving group:", err));
    };
  }, [connection, category]);

  useEffect(() => {
    const handleScroll = () => {
      if (
        window.innerHeight + window.scrollY >=
          document.body.offsetHeight - 100 &&
        !loading &&
        page < totalPages
      ) {
        setPage((p) => p + 1);
      }
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, [loading, page, totalPages]);

  useEffect(() => {
    if (
      !loading &&
      document.body.scrollHeight <= window.innerHeight &&
      page < totalPages
    ) {
      setPage((p) => p + 1);
    }
  }, [rooms, loading, totalPages, page]);

  const onClickSetPendingRooms = () => {
    setRooms((prev) => [...pendingRooms, ...prev]);
    setPendingRooms([]);
  };

  return (
    <div className="mx-auto w-full max-w-screen-2xl p-4 sm:p-7">
      <RoomGrid>
        {rooms?.length > 0 ? (
          rooms?.map((room) => (
            <RoomCard
              key={room.roomId}
              roomId={room.roomId}
              thumbnailUrl={room.thumbnailUrl}
              title={room.title}
              category={room.category}
              provider={room.provider}
              connectedUsers={room.userCount}
              isPublic={room.isPublic}
            />
          )) || null
        ) : !loading ? (
          <div className="col-span-full flex flex-col items-center gap-3 rounded-2xl border border-defaultbordercolor bg-neutral-900/70 px-4 py-16 text-center">
            <div className="p-4 rounded-2xl bg-primary/20 text-accent">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-10 h-10"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M8 10h.01M12 10h.01M16 10h.01M9 16h6m2-12H7a2 2 0 00-2 2v12l5-3 5 3V6a2 2 0 00-2-2z"
                />
              </svg>
            </div>

            <h2 className="text-lg font-semibold">
              There are no rooms here yet.
            </h2>
            <Link to="/rooms/create" className="primary-action">Create a room</Link>
          </div>
        ) : null}

        {loading && (
          <div role="status" className="col-span-full flex items-center justify-center gap-3 py-12 text-neutral-300">
            <span className="size-5 rounded-full border-2 border-accent border-t-transparent motion-safe:animate-spin" />
            Loading rooms…
          </div>
        )}
      </RoomGrid>
      {pendingRooms.length > 0 && (
        <button
          className="
            fixed bottom-6 right-6
            hover:bg-neutral-700
            bg-neutral-800 text-white
            rounded-sm
            shadow-xl
            cursor-pointer
            px-4 py-2
            flex items-center gap-2
          "
          onClick={onClickSetPendingRooms}
        >
          <Icon icon={TbReload}></Icon>
          Load {pendingRooms.length} new rooms
        </button>
      )}
    </div>
  );
}
