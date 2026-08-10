import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { AppSidebar, type AppSection } from "@/components/AppSidebar";
import { BacklogScreen } from "@/components/BacklogScreen";
import { ComicSearchPage } from "@/components/ComicSearchPage";
import { GenreSelector } from "@/components/GenreSelector";
import { HistoryScreen } from "@/components/HistoryScreen";
import { LibraryScreen } from "@/components/LibraryScreen";
import { ProfileOnboarding } from "@/components/ProfileOnboarding";
import { ProfileScreen } from "@/components/ProfileScreen";
import { PublisherSelector } from "@/components/PublisherSelector";
import { RecommendationPage } from "@/components/RecommendationPage";
import { RecommendationScreen } from "@/components/RecommendationScreen";
import { SettingsScreen } from "@/components/SettingsScreen";
import { TypeSelector } from "@/components/TypeSelector";
import { WelcomeScreen } from "@/components/WelcomeScreen";
import { BacklogProvider } from "@/context/BacklogContext";
import { LibraryProvider } from "@/context/LibraryContext";
import { ProfileProvider } from "@/context/ProfileContext";
import { SettingsProvider } from "@/context/SettingsContext";
import { useProfileContext } from "@/hooks/useProfileContext";
import { screenFade } from "@/lib/motion";
import type { ComicTypeOption } from "@/types/comic-type";
import type { GenreSelection } from "@/types/genre";
import type { ComicPublisher } from "@/types/publisher";

type AppStep = "welcome" | "publisher" | "type" | "genre" | "recommendation";

function DiscoverFlow() {
  const [step, setStep] = useState<AppStep>("welcome");
  const [selectedPublisher, setSelectedPublisher] =
    useState<ComicPublisher | null>(null);
  const [selectedType, setSelectedType] = useState<ComicTypeOption | null>(
    null,
  );
  const [selectedGenre, setSelectedGenre] = useState<GenreSelection | null>(
    null,
  );
  const reduceMotion = useReducedMotion();

  let screen = null;

  if (step === "welcome") {
    screen = (
      <WelcomeScreen
        onStart={() => {
          setStep("publisher");
        }}
      />
    );
  } else if (
    step === "recommendation" &&
    selectedPublisher &&
    selectedType &&
    selectedGenre
  ) {
    screen = (
      <RecommendationScreen
        publisher={selectedPublisher}
        comicType={selectedType}
        selectedGenre={selectedGenre}
        onBack={() => {
          setStep("genre");
        }}
      />
    );
  } else if (step === "genre" && selectedPublisher && selectedType) {
    screen = (
      <GenreSelector
        selectedPublisher={selectedPublisher}
        selectedType={selectedType}
        selectedGenre={selectedGenre}
        onBack={() => {
          setStep("type");
        }}
        onSelect={(genre) => {
          setSelectedGenre(genre);
          setStep("recommendation");
        }}
      />
    );
  } else if (step === "type" && selectedPublisher) {
    screen = (
      <TypeSelector
        selectedPublisher={selectedPublisher}
        selectedType={selectedType}
        onBack={() => {
          setStep("publisher");
        }}
        onSelect={(option) => {
          setSelectedType(option);

          if (selectedType?.id !== option.id) {
            setSelectedGenre(null);
          }

          setStep("genre");
        }}
      />
    );
  } else {
    screen = (
      <PublisherSelector
        selectedPublisher={selectedPublisher}
        onBack={() => {
          setStep("welcome");
        }}
        onSelect={(publisher) => {
          setSelectedPublisher(publisher);

          if (selectedPublisher?.id !== publisher.id) {
            setSelectedType(null);
            setSelectedGenre(null);
          }

          setStep("type");
        }}
      />
    );
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={step}
        className="min-h-screen"
        initial={reduceMotion ? false : screenFade.initial}
        animate={screenFade.animate}
        transition={reduceMotion ? { duration: 0 } : screenFade.transition}
        {...(reduceMotion ? {} : { exit: screenFade.exit })}
      >
        {screen}
      </motion.div>
    </AnimatePresence>
  );
}

function AppShell() {
  const [section, setSection] = useState<AppSection>("discover");
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const reduceMotion = useReducedMotion();
  const { needsOnboarding, createProfile, loading } = useProfileContext();

  return (
    <>
      {!loading && needsOnboarding ? (
        <ProfileOnboarding
          submitting={onboardingBusy}
          onComplete={async (input) => {
            setOnboardingBusy(true);
            await createProfile(input);
            setOnboardingBusy(false);
          }}
        />
      ) : null}

      <div className="flex min-h-screen w-full">
        <AppSidebar activeSection={section} onNavigate={setSection} />

        <div className="min-h-screen min-w-0 flex-1 overflow-y-auto">
          <div
            className={section === "discover" ? "min-h-screen" : "hidden"}
            aria-hidden={section !== "discover"}
          >
            <DiscoverFlow />
          </div>

          <AnimatePresence mode="wait">
            {section !== "discover" ? (
              <motion.div
                key={section}
                className="min-h-screen"
                initial={reduceMotion ? false : screenFade.initial}
                animate={screenFade.animate}
                transition={
                  reduceMotion ? { duration: 0 } : screenFade.transition
                }
                {...(reduceMotion ? {} : { exit: screenFade.exit })}
              >
                {section === "search" ? <ComicSearchPage /> : null}
                {section === "smart" ? <RecommendationPage /> : null}
                {section === "history" ? <HistoryScreen /> : null}
                {section === "library" ? <LibraryScreen /> : null}
                {section === "backlog" ? <BacklogScreen /> : null}
                {section === "profile" ? <ProfileScreen /> : null}
                {section === "settings" ? <SettingsScreen /> : null}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </>
  );
}

export function App() {
  return (
    <SettingsProvider>
      <LibraryProvider>
        <BacklogProvider>
          <ProfileProvider>
            <AppShell />
          </ProfileProvider>
        </BacklogProvider>
      </LibraryProvider>
    </SettingsProvider>
  );
}
