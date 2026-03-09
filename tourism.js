(function () {
      var mode = "upi";
      var trackerTimer = null;
      var trackerProgress = 0;
      var activeAmount = 0;
      var activeDistance = 0;
      var activeEta = 0;

      var cityCoords = {
        Delhi: [28.6139, 77.2090],
        Mumbai: [19.0760, 72.8777],
        Bengaluru: [12.9716, 77.5946],
        Hyderabad: [17.3850, 78.4867],
        Chennai: [13.0827, 80.2707],
        Kolkata: [22.5726, 88.3639],
        Jaipur: [26.9124, 75.7873],
        Kochi: [9.9312, 76.2673],
        Goa: [15.2993, 74.1240]
      };

      var transportMeta = {
        Flight: { logo: "\u2708", rate: 6.0, base: 1500, speedKmph: 700, minEta: 60 },
        Train: { logo: "\uD83D\uDE86", rate: 1.2, base: 250, speedKmph: 80, minEta: 1 },
        Bus: { logo: "\uD83D\uDE8C", rate: 1.0, base: 200, speedKmph: 50, minEta: 1 },
        Cab: { logo: "\uD83D\uDE95", rate: 10.0, base: 500, speedKmph: 45, minEta: 1 }
      };


      var placeCatalog = {
        agra: {
          title: "Agra - Taj Mahal",
          best: "October to March",
          note: "Sunrise Taj Mahal, Agra Fort, and Mughal heritage walk.",
          image: "https://upload.wikimedia.org/wikipedia/commons/d/da/Taj-Mahal.jpg"
        },
        jaipur: {
          title: "Jaipur - Pink City",
          best: "November to February",
          note: "Hawa Mahal, Amer Fort, city palaces and local markets.",
          image: "https://upload.wikimedia.org/wikipedia/commons/9/9b/Hawa_Mahal_2011.jpg"
        },
        kerala: {
          title: "Kerala - Backwaters",
          best: "September to March",
          note: "Alleppey houseboats, lagoons, coconut groves and village life.",
          image: "https://upload.wikimedia.org/wikipedia/commons/3/3b/Kerala_Backwaters.jpg"
        },
        goa: {
          title: "Goa - Coastal Escape",
          best: "November to February",
          note: "Beaches, old Goa churches, cafes and sunset coastline drives.",
          image: "https://upload.wikimedia.org/wikipedia/commons/5/5f/Goa_beach_view.jpg"
        },
        himalaya: {
          title: "Himalayas - Snow Trails",
          best: "March to June",
          note: "Mountain views, valley drives, cool weather and trekking routes.",
          image: "https://upload.wikimedia.org/wikipedia/commons/0/0f/Himalayas%2C_Ladakh.jpg"
        },
        rajasthan: {
          title: "Rajasthan - Fort Routes",
          best: "October to March",
          note: "Jaisalmer forts, desert camps, folk music and heritage streets.",
          image: "https://upload.wikimedia.org/wikipedia/commons/5/5f/Jaisalmer_Fort.jpg"
        }
      };
      var foodByTransport = {
        Flight: {
          north: ["Paneer Tikka Wrap", "Aloo Paratha Roll", "Masala Chai"],
          south: ["Mini Idli Box", "Lemon Rice", "Filter Coffee"]
        },
        Train: {
          north: ["Rajma Chawal", "Veg Biryani", "Samosa + Chai"],
          south: ["Curd Rice", "Medu Vada", "Tomato Rice"]
        },
        Bus: {
          north: ["Chole Kulche", "Thepla Roll", "Kachori"],
          south: ["Masala Dosa", "Upma", "Pongal"]
        },
        Cab: {
          north: ["Stuffed Paratha", "Poha", "Lassi"],
          south: ["Podi Idli", "Appam", "Coconut Water"]
        }
      };

      function byId(id) { return document.getElementById(id); }
      function value(id) { return (byId(id).value || "").trim(); }

      function notifyUser(message) {
        byId("notifyText").textContent = "Notification: " + message;
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification(message);
        }
      }

      function requestNotificationPermission() {
        if ("Notification" in window && Notification.permission === "default") {
          Notification.requestPermission();
        }
      }

      function toRad(v) { return v * (Math.PI / 180); }

      function getDistanceKm(from, to) {
        if (!cityCoords[from] || !cityCoords[to]) return 0;
        var c1 = cityCoords[from];
        var c2 = cityCoords[to];
        var r = 6371;
        var dLat = toRad(c2[0] - c1[0]);
        var dLon = toRad(c2[1] - c1[1]);
        var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(toRad(c1[0])) * Math.cos(toRad(c2[0])) *
          Math.sin(dLon / 2) * Math.sin(dLon / 2);
        var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.max(1, Math.round(r * c));
      }

      function getEtaMinutes(distance, transport) {
        var meta = transportMeta[transport];
        var computed = Math.ceil((distance / meta.speedKmph) * 60);
        return Math.max(meta.minEta, computed);
      }

      function getFare(distance, transport) {
        var meta = transportMeta[transport];
        return Math.round(meta.base + distance * meta.rate);
      }

      function maskedCard(num) {
        var digits = num.replace(/\D/g, "");
        if (!digits) return "XXXX XXXX XXXX XXXX";
        return "XXXX XXXX XXXX " + digits.slice(-4);
      }

      function formatCardInput() {
        var input = byId("cardNumber");
        var digits = input.value.replace(/\D/g, "").slice(0, 16);
        input.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
      }

      function formatExpiryInput() {
        var input = byId("cardExpiry");
        var digits = input.value.replace(/\D/g, "").slice(0, 4);
        input.value = digits.length >= 3 ? digits.slice(0, 2) + "/" + digits.slice(2) : digits;
      }

      function updateFoodLists(transport) {
        var foods = foodByTransport[transport];
        byId("northFood").innerHTML = foods.north.map(function (f) { return "<li>" + f + "</li>"; }).join("");
        byId("southFood").innerHTML = foods.south.map(function (f) { return "<li>" + f + "</li>"; }).join("");
      }

      function updateTripCalculation() {
        var from = value("fromCity");
        var to = value("toCity");
        var transport = value("transportType");

        if (!from || !to || from === to) {
          byId("tripAutoSummary").textContent = "Distance: -- km | Fare: INR -- | ETA: --";
          byId("upiAmountAuto").value = "";
          byId("cardAmountAuto").value = "";
          return;
        }

        activeDistance = getDistanceKm(from, to);
        activeAmount = getFare(activeDistance, transport);
        activeEta = getEtaMinutes(activeDistance, transport);

        byId("tripAutoSummary").textContent = "Distance: " + activeDistance + " km | Fare: INR " + activeAmount + " | ETA: " + activeEta + " min";
        if (byId("liveFareChip")) byId("liveFareChip").textContent = "INR " + activeAmount;
        byId("upiAmountAuto").value = activeAmount;
        byId("cardAmountAuto").value = activeAmount;

        byId("transportLogo").textContent = transportMeta[transport].logo;
        byId("transportLabel").textContent = transport;
        byId("etaText").textContent = "ETA: " + activeEta + " minutes";
        updateFoodLists(transport);
        updatePreviews();
      }

      function updatePreviews() {
        var uId = value("upiId") || "name@bank";
        var uName = value("upiName") || "Account holder";
        byId("upiPreview").textContent = "UPI Preview: " + uName + " | " + uId + " | INR " + (activeAmount || 0);

        var cName = value("cardName") || "Card Holder";
        var cNum = maskedCard(value("cardNumber"));
        var cExp = value("cardExpiry") || "MM/YY";
        byId("cardPreview").textContent = "Card Preview: " + cName + " | " + cNum + " | Exp " + cExp + " | INR " + (activeAmount || 0);
      }

      function switchMode(newMode) {
        mode = newMode;
        document.querySelectorAll(".pay-mode").forEach(function (btn) {
          btn.classList.toggle("active", btn.getAttribute("data-mode") === newMode);
        });
        byId("upiPanel").classList.toggle("active", newMode === "upi");
        byId("cardPanel").classList.toggle("active", newMode === "card");
      }

      function getSimulationSeconds(etaMinutes, transport) {
        var base = transport === "Flight" ? 60 : Math.max(20, Math.round(etaMinutes * 0.6));
        return Math.min(120, base);
      }

      function startTracking() {
        if (trackerTimer) clearInterval(trackerTimer);
        trackerProgress = 0;

        var from = value("fromCity");
        var to = value("toCity");
        var transport = value("transportType");
        var simSeconds = getSimulationSeconds(activeEta, transport);
        var tickMs = 1000;
        var totalTicks = Math.max(10, Math.floor((simSeconds * 1000) / tickMs));
        var step = 100 / totalTicks;

        byId("routeText").textContent = "Route: " + from + " -> " + to + " | " + transport + " " + transportMeta[transport].logo;
        byId("trackBadge").textContent = "Tracking active";
        byId("trackText").textContent = transport + " scheduled. Waiting to move.";
        byId("etaText").textContent = "ETA: " + activeEta + " minutes";
        byId("trackFill").style.width = "0%";

        notifyUser(transport + " for " + from + " to " + to + " has started moving.");

        trackerTimer = setInterval(function () {
          trackerProgress += step;
          if (trackerProgress > 100) trackerProgress = 100;
          byId("trackFill").style.width = trackerProgress.toFixed(1) + "%";

          if (trackerProgress < 10) {
            byId("trackText").textContent = transport + " at origin station/terminal.";
          } else if (trackerProgress < 70) {
            byId("trackText").textContent = transport + " is moving towards destination.";
          } else if (trackerProgress < 100) {
            byId("trackText").textContent = transport + " nearing destination stop.";
          } else {
            byId("trackText").textContent = transport + " reached destination and stopped.";
            byId("trackBadge").textContent = "Arrived";
            notifyUser(transport + " has reached and stopped at destination.");
            clearInterval(trackerTimer);
          }
        }, tickMs);
      }

      function validatePayment() {
        if (!value("fromCity") || !value("toCity") || value("fromCity") === value("toCity")) {
          return "Please select different from/to cities.";
        }
        if (!activeAmount) {
          return "Trip amount could not be calculated. Please reselect route.";
        }

        if (mode === "upi") {
          if (!value("upiId") || !value("upiName")) return "Please fill all UPI details.";
          if (!value("upiId").includes("@")) return "Please enter a valid UPI ID.";
        } else {
          var cardDigits = value("cardNumber").replace(/\D/g, "");
          if (!value("cardName") || !value("cardExpiry") || !value("cardCvv") || cardDigits.length < 16) {
            return "Please fill all valid card details.";
          }
        }
        return "";
      }

      function setStatus(text, ok) {
        var el = byId("paymentStatus");
        el.style.display = "block";
        if (ok) {
          el.className = "payment-status success";
          el.textContent = text;
        } else {
          el.className = "payment-status";
          el.style.background = "#ffe9e9";
          el.style.border = "1px solid #f2b1b1";
          el.style.color = "#8f1f1f";
          el.textContent = text;
        }
      }

      function smoothTo(id) {
        var el = byId(id);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }

      function wireButtons() {
        byId("planTripBtn").addEventListener("click", function (e) { e.preventDefault(); smoothTo("booking-flow"); });
        byId("startExploreBtn").addEventListener("click", function (e) { e.preventDefault(); smoothTo("destinations"); });
        byId("viewPlanBtn").addEventListener("click", function (e) { e.preventDefault(); smoothTo("itinerary"); });

        byId("findRouteBtn").addEventListener("click", function () {
          smoothTo("booking-flow");
          setStatus("Trip assistant ready. Select your from/to cities and transport.", true);
        });

        byId("subscribeBtn").addEventListener("click", function () {
          var email = value("newsletterEmail");
          if (!email || email.indexOf("@") === -1) {
            alert("Please enter a valid email to subscribe.");
            return;
          }
          alert("Subscribed successfully for travel updates.");
        });
      }

      document.querySelectorAll(".pay-mode").forEach(function (btn) {
        btn.addEventListener("click", function () { switchMode(btn.getAttribute("data-mode")); });
      });

      ["fromCity", "toCity", "transportType", "travelDate"].forEach(function (id) {
        byId(id).addEventListener("change", updateTripCalculation);
      });

      ["upiId", "upiName", "cardName", "cardNumber", "cardExpiry", "cardCvv"].forEach(function (id) {
        byId(id).addEventListener("input", function () {
          if (id === "cardNumber") formatCardInput();
          if (id === "cardExpiry") formatExpiryInput();
          updatePreviews();
        });
      });

      byId("payNowBtn").addEventListener("click", function () {
        var err = validatePayment();
        if (err) {
          setStatus(err, false);
          return;
        }

        var btn = byId("payNowBtn");
        btn.disabled = true;
        btn.textContent = "Processing payment...";
        setStatus("Payment is processing. Please wait 5 seconds...", true);

        setTimeout(function () {
          btn.disabled = false;
          btn.textContent = "Pay Now (5 sec)";
          setStatus("Payment done successfully. Notification sent: Payment done.", true);
          notifyUser("Payment done for INR " + activeAmount + ". Tracking started.");
          startTracking();
        }, 5000);
      });

      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("show");
          }
        });
      }, { threshold: 0.14 });

      document.querySelectorAll(".reveal").forEach(function (el) { observer.observe(el); });

      var galleryGrid = document.querySelector(".gallery-grid");
      if (galleryGrid) {
        galleryGrid.addEventListener("click", function (event) {
          var item = event.target.closest(".gallery-item");
          if (!item) return;

          var key = item.getAttribute("data-key");
          var place = placeCatalog[key];
          if (!place) return;

          document.querySelectorAll(".gallery-item").forEach(function (x) {
            x.classList.remove("active");
          });
          item.classList.add("active");

          byId("placeDetailsBox").classList.add("show");
          byId("placeDetailsTitle").textContent = place.title;
          byId("placeDetailsBest").textContent = "Best time: " + place.best;
          byId("placeDetailsNote").textContent = place.note;
          byId("placeDetailsImage").src = place.image;
          byId("placeDetailsImage").alt = place.title;
        });
      }

      requestNotificationPermission();
      wireButtons();
      updateTripCalculation();
      updatePreviews();
    })();
